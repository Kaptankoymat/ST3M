// Command line: validates and solves a scene, compares two models and prepares documents for publishing.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solveScene, validate, verify, defaults, diagram, len } from './solver.mjs'
import * as O from './explain.mjs'
import { mergeScene, joinPieces, expandParts, usedParts, summary, advance, emptyLibrary } from './memory.mjs'
import { expandShorthand } from './shorthand.mjs'
import READY from './parts.mjs'

const [, , command, ...arg] = process.argv
const readJson = f => JSON.parse(readFileSync(f, 'utf8'))
const HELP = `Usage:
  node statics.mjs start [folder]                Get the current version and print everything needed to write a scene
  node statics.mjs prepare scene-list|scene.json folder [--library library.json] [--model model.json]... [--photo url]
                                                 Apply differences, validate, write the documents to send and the new library
  node statics.mjs check scene.json              Validate, solve and print the solution path
  node statics.mjs compare a.json b.json         Compare the answers of two independent models
  node statics.mjs embed scene.json template.html out.html    Embed the scene in a single-file page`

function inspect(f, raw = readJson(f)) {
  if (raw.base) throw Error('This file only holds differences. Run prepare first, then pass the full-scene.json it writes.')
  const s = expandParts(validate(expandShorthand(raw))), r = solveScene(s), problems = [], not = []
  if (r.undetermined.length) problems.push(`No unique solution: ${r.undetermined.join(', ')} cannot be determined. There may be an extra support or a missing pin.`)
  if (!verify(s, r).ok) problems.push('The independent equilibrium check failed.')
  problems.push(...r.warnings)
  if (!s.ask?.length) problems.push('"ask" is empty: add the quantities the problem asks for.')
  if (!s.given?.length) not.push('"given" is missing: the student cannot compare the data you read with the figure.')
  for (const l of s.loads ?? []) if (l.force && !l.cable && /cable|rope|cord|chain|wire/i.test(l.name ?? '')) not.push(`"${l.name}" sounds like a rope but none is drawn. If the figure shows one, add "cable": true to the load.`)
  const usedNames = new Set()
  const walk = x => { if (typeof x === 'string') usedNames.add(x); else if (x && typeof x === 'object') Object.values(x).forEach(walk) }
  for (const k of ['bodies', 'connections', 'loads', 'dims', 'angles', 'scenery', 'diagrams', 'labels']) walk(s[k])
  const empty = Object.keys(s.points).filter(p => !usedNames.has(p)); if (empty.length) not.push(`Unused point: ${empty.join(', ')}`)
  const v0 = defaults(s)
  for (const [k, p] of Object.entries(s.params ?? {})) if (typeof p === 'object' && p.min !== undefined) {
    if (!(p.min <= p.value && p.value <= p.max)) problems.push(`${k}: value is outside min-max.`)
    for (const v of [p.min, p.max]) try { const q = solveScene(s, { ...v0, [k]: v }); if (q.warnings.length) not.push(`${k}=${v}: ${q.warnings[0]} (you may narrow the range)`) } catch (e) { not.push(`${k}=${v}: ${e.message} (you may narrow the range)`) }
  }
  for (const d of s.diagrams ?? []) diagram(s, r, d)
  return { s, r, problems, not }
}

/** A difference of N/kN or m/mm must not count as a "different result". */
const FORCE_UNITS = { N: 1, kN: 1e3, MN: 1e6 }, LENGTH_UNITS = { m: 1, cm: .01, mm: .001 }
function unitScale(s, c) {
  if (c.expr !== undefined && !/^\s*\w+\.\w+\s*$/u.test(c.expr)) return 1
  const k = c.comp ?? c.expr?.split('.')[1]?.trim() ?? 'T', m = c.momentOf !== undefined || k === 'M' || /^m[xyz]$/.test(k)
  return (FORCE_UNITS[s.units?.force ?? 'N'] ?? 1) * (m ? LENGTH_UNITS[s.units?.length ?? 'm'] ?? 1 : 1)
}

/** The format of a file saved from the database depends on the environment; this finds the wanted object inside. */
function locate(f, fits) {
  const m = readFileSync(f, 'utf8'), candidate = []
  const tryParse = x => { try { candidate.push(JSON.parse(x)) } catch { /* this chunk is not JSON */ } }
  tryParse(m); if (!candidate.length) for (const l of m.split('\n')) if (l.trim().startsWith('{')) tryParse(l)
  if (!candidate.length) tryParse(m.slice(m.indexOf('{'), m.lastIndexOf('}') + 1))
  const walk = x => { if (!x || typeof x !== 'object') return null; if (fits(x)) return x; if (typeof x.json === 'string') { const y = walk(JSON.parse(x.json)); if (y) return y } for (const v of Object.values(x)) { const y = walk(v); if (y) return y } return null }
  for (const a of candidate) { const y = walk(a); if (y) return y }
  return null
}
/** A file listing the page's "scene" collection, or a single scene file. */
function readDraft(f) {
  const rows = [], walk = x => { if (!x || typeof x !== 'object') return; if (x.data && typeof x.data === 'object' && /^\d/.test(x.id ?? '')) rows.push(x); else Object.values(x).forEach(walk) }
  const m = readFileSync(f, 'utf8'); let whole
  try { whole = JSON.parse(m); walk(whole) } catch { for (const l of m.split('\n')) if (l.trim().startsWith('{')) try { walk(JSON.parse(l)) } catch { /* this line is not a document */ } }
  if (rows.length) return { diff: joinPieces(rows.map(x => ({ ...x.data, order: parseFloat(x.id) }))), live: true }
  if (!whole) throw Error('No scene or live part found in the file.')
  return { diff: whole, live: false }
}
function prepare(draftPath, folder, opts) {
  const { diff, live } = readDraft(draftPath), pool = new Map(), here = dirname(fileURLToPath(import.meta.url))
  mkdirSync(folder, { recursive: true })
  const take = f => { const m = locate(f, x => x.bodies && x.connections || x.part && x.title); if (m) pool.set(m.part ? 'part-' + m.title : m.id, m) }
  for (const d of [join(here, '../examples'), join(here, '../../examples')]) if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.json')) take(join(d, f))
  for (const f of readdirSync(folder)) if (/^model-.*\.json$/.test(f)) take(join(folder, f))
  opts.model.forEach(take)
  if (live && diff.base) throw Error('"base" cannot be used in live parts. Write the differences to scene.json and pass that file instead.')
  let s = diff, inherited = []
  if (diff.base) {
    const b = pool.get(diff.base); if (!b) throw Error(`"${diff.base}" model not found. Save the document model/${diff.base} from the memory page to a file and pass it with --model.`)
    if (!diff.id || diff.id === diff.base) throw Error('Give the new scene its own "id".')
    if (!diff.title) throw Error('Give the new scene a "title".')
    s = mergeScene(b, diff)
    const value = p => typeof p === 'object' ? p.value : p, fp = diff.params ?? {}
    inherited = [...Object.entries(s.params ?? {}).filter(([k]) => !(k in fp)).map(([k, p]) => `${p.label ?? k} = ${value(p)} ${p.unit ?? ''}`.trim()),
      ...Object.entries(s.points).filter(([k, p]) => !(k in (diff.points ?? {})) && p.some(x => typeof x === 'number' ? x !== 0 : /\d/.test(x))).map(([k, p]) => `${k} (${p.join('; ')})`),
      ...(s.loads ?? []).filter(l => !(diff.loads ?? []).some(q => q.id === l.id)).map(l => `${l.name ?? l.id}: ${JSON.stringify(l.size !== undefined ? [l.size, l.toward ?? l.angle ?? l.dir] : l.force ?? l.moment ?? [l.w0, l.w1])}`),
      ...s.connections.filter(c => !(diff.connections ?? []).some(q => q.id === c.id)).map(c => `${c.name ?? c.id} [${c.type}]`)]
  }
  const pk = usedParts(s)
  for (const p of pk) if (!s.parts?.[p] && !READY[p]) { const m = pool.get('part-' + p); if (!m) throw Error(`"${p}" part not found. Define it under "parts" or pass the document model/part-${p} with --model.`); s = { ...s, parts: { ...s.parts, [p]: m.part } } }
  if (!/^[a-z0-9-]{1,60}$/.test(s.id ?? '')) throw Error('"id" must be short, lowercase ASCII: "crane-arm".')
  const { r, problems, not } = inspect(null, s)
  if (problems.length) return console.log('PROBLEM\n  ' + [...problems, ...not].join('\n  ')), process.exitCode = 1
  if (opts.photo) s = { ...s, image: opts.photo }
  const write = (title, x) => { const f = join(folder, title); writeFileSync(f, JSON.stringify(x)); return f }, is = []
  write('full-scene.json', s)
  const pageDocs = live ? opts.photo ? [['scene/90', write('photo.json', { image: opts.photo })]] : [] : [['scene/1', write('piece.json', { ...s, fbd: s.fbd ?? O.primaryBodies(s), done: true })]]
  // Memory: a scene written as differences repeats the old model and gets no entry of its own
  const fresh = [], { image, ...clean } = s
  if (!diff.base) { fresh.push({ id: s.id, title: s.title ?? s.id, kind: 'model', summary: summary(s) }); is.push(['model/' + s.id, write(`model-${s.id}.json`, { json: JSON.stringify(clean) })]) }
  for (const [p, d] of Object.entries(diff.parts ?? {})) if (pk.includes(p)) { fresh.push({ id: 'part-' + p, title: p, kind: 'part', summary: `${d.length} drawing items` }); is.push(['model/part-' + p, write(`model-part-${p}.json`, { json: JSON.stringify({ title: p, part: d }) })]) }
  const L = advance(opts.library ? locate(opts.library, x => Array.isArray(x.active)) : emptyLibrary(), { id: s.id, used: [diff.base, ...pk.filter(p => !diff.parts?.[p]).map(p => 'part-' + p)].filter(Boolean), fresh })
  write('library.json', L); is.push(['memory/library', write(`library-${s.id}.json`, L)])
  console.log(`OK: ${s.title}`); for (const q of r.answers) console.log(`  ${q.name} = ${O.formatNumber(q.value, 4)} ${q.unit ?? ''}`)
  if (inherited.length) console.log(`\nCARRIED OVER FROM THE OLD MODEL, check each one against the new figure:\n  ${inherited.join('\n  ')}`)
  if (diff.base && JSON.stringify(pool.get(diff.base).units ?? {}) !== JSON.stringify(s.units ?? {})) console.log('\nWARNING: units differ from the old model. Convert every inherited load and dimension.')
  if (not.length) console.log('\nNOTES\n  ' + not.join('\n  '))
  console.log('\nWHAT THE MODEL SAYS, compare it with the figure')
  for (const l of r.knowns) { const t = l.parts[0], v = t.F ?? t.M; console.log(`  ${l.load.name ?? l.id}: ${O.formatNumber(len(v), 4)}, direction (${v.slice(0, s.dim === 2 && t.F ? 2 : 3).map(x => O.formatNumber(x / (len(v) || 1), 3)).join('; ')})${t.r ? `, at (${t.r.slice(0, s.dim).map(x => O.formatNumber(x, 3)).join('; ')})` : ''}`) }
  for (const u of new Set(r.unknowns.map(u => u.con))) { const q = r.unknowns.filter(x => x.con === u); console.log(`  ${u.name ?? u.id} [${u.type}]: ${q.map(x => `${O.symbolOf(x)} = ${O.formatNumber(+x.value.toPrecision(5), 3)} ${s.units?.force ?? 'N'}${x.comp[0].toLowerCase() === 'm' ? '·' + (s.units?.length ?? 'm') : ''}`).join(', ')}`) }
  const printDocs = q => q.forEach(([p, f]) => console.log(`  ${p}  ←  ${f}`))
  if (pageDocs.length) { console.log('\nWRITE TO THE PROBLEM PAGE'); printDocs(pageDocs) }
  console.log('\nWRITE TO THE MEMORY PAGE IN ONE CALL (pass the version of documents that exist)'); printDocs(is)
}

/** One call instead of five: newest files, newer rules if there are any, facts about the page, both references. */
function start(folder = 'st3m-latest') {
  const own = join(dirname(fileURLToPath(import.meta.url)), '..'), git = (...a) => spawnSync('git', a, { timeout: 15000, stdio: 'ignore' })
  existsSync(join(folder, '.git')) ? git('-C', folder, 'pull', '-q', '--ff-only') : git('clone', '-q', '--depth', '1', 'https://github.com/Kaptankoymat/ST3M.git', folder)
  const latest = join(folder, 'skills/statics-workshop'), S = existsSync(join(latest, 'SKILL.md')) ? latest : own, text = f => readFileSync(join(S, f), 'utf8')
  console.log(`FILES: ${resolve(S)}${S === own ? '  (no connection to the repository, using the installed copy)' : ''}`)
  if (S !== own && existsSync(join(own, 'assets/statics-workshop.html'))) console.log(readFileSync(join(own, 'assets/statics-workshop.html'), 'utf8') === text('assets/statics-workshop.html') ? 'PAGE IS CURRENT: the page you published from the installed copy can stay.' : `PAGE IS OLDER THAN THE REPOSITORY: publish ${resolve(S, 'assets/statics-workshop.html')} to the page you just created, together with your next step.`)
  // Saving a skill may rewrite its header, so only the text below it counts
  const rules = x => x.replace(/^---[\s\S]*?\n---\s*/, '').trim().split('\n'), had = new Set(existsSync(join(own, 'SKILL.md')) ? rules(readFileSync(join(own, 'SKILL.md'), 'utf8')) : []), fresh = []
  let head = ''; for (const l of had.size ? rules(text('SKILL.md')) : []) { if (l.startsWith('#')) head = l; if (l.trim() && !had.has(l)) { if (head && l !== head) fresh.push(head); head = ''; fresh.push(l) } }
  if (fresh.length) console.log(fresh.join('\n').length < 7000 ? `\nTHE RULES CHANGED. These lines are new or replace the ones you were given:\n\n${fresh.join('\n')}` : `\nTHE RULES CHANGED A LOT. Read ${resolve(S, 'SKILL.md')} before you go on and follow it instead of the text you were given.`)
  for (const f of ['statics-workshop.html', 'memory.html']) { const t = text('assets/' + f), out = [...new Set(t.match(/(?:src|href)="https?:[^"]+|\b(?:fetch|sendBeacon|importScripts)\([^)]{0,40}|new (?:WebSocket|XMLHttpRequest)\b/g) ?? [])]; console.log(`PAGE: assets/${f}, ${Math.round(t.length / 1024)} KB, built from src/ in the repository. ${out.length ? 'Loads from outside: ' + out.join(', ') : 'Loads nothing from outside.'}`) }
  console.log(`\nAFTER THE LAST PIECE: node "${resolve(S, 'scripts/statics.mjs')}" prepare SCENE-LIST-FILE work --library LIBRARY-FILE`)
  const [now, later] = text('references/connection.md').split('## How does the memory work?')
  console.log(`\n${now.trim()}\n${later ? '\nHow the memory counts, what the student is looking at, and working without a publishing tool: references/connection.md, only when you need it.\n' : ''}\n${text('references/scene-language.md')}`)
}

try {
  if (command === 'start') start(arg[0])
  else if (command === 'check' && arg[0]) {
    const { s, r, problems, not } = inspect(arg[0]), b = s.units?.force ?? 'N'
    console.log(`${s.title ?? arg[0]}: ${r.equationCount} equations, ${r.unknowns.length} unknowns\n\nANSWERS`)
    for (const q of r.answers) console.log(`  ${q.name} = ${O.formatNumber(q.value, 4)} ${q.unit ?? ''}`)
    console.log(`\nALL UNKNOWNS (${b})`)
    for (const u of r.unknowns) console.log(`  ${u.key.padEnd(10)} ${O.symbolOf(u).padEnd(8)} ${O.formatNumber(u.value, 3)}`)
    if (!r.undetermined.length) { console.log('\nSOLUTION PATH'); const T = []; for (const a of O.solutionPath(s, r).steps) { const found = O.determined(r, T); T.push(a.t); console.log(`  ${O.bodyName(s, a.k)}, ${O.equationName(s, a.eq, a.about)}:  ${O.equationText(a.t, found)}   ${a.solvedKeys.length ? a.solvedKeys.map(k => O.symbolOf(r.unknowns.find(u => u.key === k)) + ' = ' + O.formatNumber(r.scope[k])).join(', ') : '(solved together with the next equation)'}`) }
      const empty = r.equationCount - r.unknowns.length; if (empty > 0) console.log(`  Note: ${empty} extra equations: a part is free in a direction no load acts in (spinning about its own axis, or swaying on parallel links). That is fine if the figure is like that; otherwise a support is missing.`) }
    for (const d of s.diagrams ?? []) { const q = diagram(s, r, d), m = q.pts.reduce((a, p) => Math.abs(p.M) > Math.abs(a.M) ? p : a); console.log(`\nDIAGRAM ${d.body}: largest |M| ${O.formatNumber(Math.abs(m.M), 3)}, x = ${O.formatNumber(m.x, 3)}`) }
    if (not.length) console.log('\nNOTES\n  ' + not.join('\n  '))
    console.log(problems.length ? '\nPROBLEM\n  ' + problems.join('\n  ') : '\nOK: equilibrium holds and the solution is unique. This does not prove that the figure was read correctly.')
    process.exitCode = problems.length ? 1 : 0
  } else if (command === 'prepare' && arg[1]) {
    const opts = { model: [], library: null, photo: null }
    for (let i = 2; i < arg.length; i += 2) { const k = arg[i].replace(/^--/, ''); if (!(k in opts) || !arg[i + 1]) throw Error(`Unknown option: ${arg[i]}`); k === 'model' ? opts.model.push(arg[i + 1]) : opts[k] = arg[i + 1] }
    prepare(arg[0], arg[1], opts)
  } else if (command === 'compare' && arg[1]) {
    const [a, b] = arg.slice(0, 2).map(f => { try { const q = inspect(f), k = q.problems.filter(x => !q.r.warnings.includes(x)); for (const u of q.r.warnings) console.log(`  warning (${f}): ${u}`); return k.length ? { error: k[0] } : Object.fromEntries(q.r.answers.map(c => [c.name, c.value * unitScale(q.s, c)])) } catch (e) { return { error: e.message } } })
    let diff = false
    if (a.error || b.error) { diff = true; console.log('  model 1:', a.error ?? 'solved', '\n  model 2:', b.error ?? 'solved') }
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], z = b[k], m = Math.max(Math.abs(x ?? 0), Math.abs(z ?? 0)), same = x !== undefined && z !== undefined && Math.abs(Math.abs(x) - Math.abs(z)) <= .01 * m + 1e-9, isr = same && m > 1e-9 && Math.sign(x) !== Math.sign(z)
      if (!same) diff = true
      console.log(`  ${k}: ${x === undefined ? 'none' : O.formatNumber(x, 3)} | ${z === undefined ? 'none' : O.formatNumber(z, 3)}  ${same ? (isr ? 'same size, opposite sign (check the direction convention)' : 'same') : 'DIFFERENT'}`)
    }
    console.log(diff ? '\nDIFFERENT: go back to the figure and find what the two models read differently.' : '\nSAME: two independent readings agree.')
    process.exitCode = diff ? 1 : 0
  } else if (command === 'embed' && arg[2]) {
    const { s, problems } = inspect(arg[0]); if (problems.length) throw Error(problems.join('\n'))
    const t = readFileSync(arg[1], 'utf8'), k = /(<script type="application\/json" id="embedded">)null(<\/script>)/
    if (!k.test(t)) throw Error('The template has no place for a scene.')
    writeFileSync(arg[2], t.replace(k, (_, a, b) => a + JSON.stringify(s).replace(/</g, '\\u003c') + b)); console.log('Written:', arg[2])
  } else { console.log(HELP); process.exitCode = 2 }
} catch (e) { console.error('ERROR:', e instanceof SyntaxError ? 'Could not read JSON: ' + e.message : e.message); process.exitCode = 1 }
