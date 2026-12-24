import { solveScene, verify, validate, defaults, diagram, actionsOn, bodyOf, add, mul, sub, len, dot, cross } from './solver.mjs'
import { variables, evaluate } from './expression.mjs'
import * as O from './explain.mjs'
import { createView, subscript } from './view.mjs'
import { convertLegacy } from './legacy.mjs'
import { expandParts, joinPieces } from './memory.mjs'
import { expandShorthand } from './shorthand.mjs'
import { draft, upTo, largestForce } from './draft.mjs'
import * as D from './edit.mjs'
import { skeleton, groupSkeleton, overlaps, concurrent } from './skeleton.mjs'
import EXAMPLES from './examples.mjs'

const $ = id => document.getElementById(id)
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : e.setAttribute(k, v === true ? '' : v)
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k)
  return e
}
const y = (tag, text, props) => subscript(h(tag, props), text)

// Inside Claude a page holds a single problem; opened as a file it shows the examples and the import dialog.
const embedded = JSON.parse($('embedded').textContent), single = !!embedded || !!globalThis.claude?.use
document.body.classList.toggle('single', single)

const scenes = new Map(EXAMPLES.map(s => [s.id, s]))
let s, cs, r, vals, edits, selected, warnings = null, stuck = false, forceScale = 1, loadScale = 1, dragStep = 1, diagramOpen = false, cut = null, sysView, freeView, db, editable
const forceUnit = () => s.units?.force ?? 'N', lengthUnit = () => s.units?.length ?? 'm'

// --- Scene ---------------------------------------------------------------
function prepareScene(raw) {
  let q = typeof raw === 'string' ? JSON.parse(raw) : structuredClone(raw)
  if (['spring', 'pair', 'chain', 'beam', 'network'].includes(q.type) && !q.bodies) q = convertLegacy(q, EXAMPLES)
  q = expandParts(validate(expandShorthand(q)))
  q.title = String(q.title ?? 'Untitled problem').slice(0, 80)
  q.id = String(q.id ?? q.title).toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60)
  const c = solveScene(q)
  if (c.undetermined.length) throw Error('The scene has no unique solution: ' + c.undetermined.join(', ') + ' cannot be determined.')
  if (!verify(q, c).ok) throw Error('The independent equilibrium check failed.')
  return q
}
const loadId = (l, i) => l.id ?? 'load' + (i + 1)
/** What the student drags or types is applied to a copy; the original scene stays intact. */
function recompute() {
  const v = { ...r?.vals, ...vals }, k = D.applyShifts(s, edits.shifts, v)
  const q = { ...k, points: { ...k.points, ...edits.points }, angles: D.followForces(k, v, edits.forces), loads: (k.loads ?? []).map((l, i) => { const id = loadId(l, i); return edits.forces[id] ? { ...l, force: edits.forces[id] } : id in edits.mom ? { ...l, moment: edits.mom[id] } : id in edits.ratio ? { ...l, w0: `(${l.w0})*(${edits.ratio[id]})`, w1: `(${l.w1})*(${edits.ratio[id]})` } : l }) }
  const c = solveScene(q, vals)
  cs = q; r = c; stuck = false; warnings = c.warnings[0] ? 'No longer in equilibrium. ' + c.warnings[0] : null
}
/** Arrow lengths. Fixed while dragging; renewed when a typed value does not fit or becomes too small to see. */
function rescale(always = true) {
  const F = [...r.unknowns.map(u => u.comp[0] === 'm' || u.comp === 'M' ? 0 : Math.abs(u.value)), ...r.knowns.filter(l => !l.spread).map(l => l.parts[0].F ? len(l.parts[0].F) : 0)]
  const peak = Math.max(...F, 1e-9), w = Math.max(1e-9, ...r.knowns.filter(l => l.spread).flatMap(l => [Math.abs(l.spread.a), Math.abs(l.spread.b)])), outOfRange = x => x > 2.3 || x < .3
  if (always || outOfRange(peak * forceScale)) { forceScale = 1.45 / peak; const p = 10 ** Math.floor(Math.log10(peak / 50)); dragStep = [1, 2, 5, 10].map(x => x * p).find(x => x >= peak / 60) }
  if (always || outOfRange(w * loadScale)) loadScale = 1.05 / w
}
function openScene(id) {
  const wasBuilding = !!build?.framed; endDraft()
  s = scenes.get(id); r = null; resetEdits(); cut = null; diagramOpen = false; rescale()
  selected = O.selectable(s)[0]
  $('heading').textContent = s.title
  fillPicker(); drawPanel(); drawChips(); sysView?.frame(cs, r, null, wasBuilding); frameFree(wasBuilding); draw(); saveProgress()
}
function resetEdits() {
  edits = { forces: {}, points: {}, ratio: {}, mom: {}, shifts: [] }; vals = defaults(s); recompute()
  editable = { measure: new Set((s.dims ?? []).flatMap((d, i) => D.driverOf(s, r.vals, v => D.dimLength(s, v, d)) === false ? [] : [i])), ang: new Set((s.angles ?? []).flatMap((o, i) => D.driverOf(s, r.vals, v => D.angleValue(s, v, o)) ? [i] : [])) }
}
function fillPicker() {
  if (single) return
  const done = [...scenes.values()].filter(q => !EXAMPLES.includes(q)).reverse(), op = q => h('option', { value: q.id }, q.title)
  $('picker').replaceChildren(...(done.length ? [h('optgroup', { label: 'Your problems' }, done.map(op))] : []), h('optgroup', { label: 'Examples' }, EXAMPLES.map(op)))
  $('picker').value = s.id
}

// --- Live build: parts land one by one as pieces arrive from Claude ---
let build = single && !embedded ? { placed: [], shown: new Set() } : null, lastReceived
const canonical = q => JSON.stringify(q, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v)
const physics = q => canonical([q.dim, q.up, q.units, q.points, q.bodies, q.connections, q.loads, q.params, q.solve, q.ask])
const setStatus = m => { $('status').textContent = m; $('status').classList.toggle('busy', m.startsWith('Claude')) }
function watchBuild() { clearTimeout(watchdog); watchdog = setTimeout(() => { if (build) setStatus('The build stopped halfway. You can ask Claude in the chat to continue.') }, 180000) }
let watchdog
/** All pieces of the scene that have arrived so far. */
function received(pieces, first) {
  const text = canonical(pieces); if (text === lastReceived || !pieces.length) return
  lastReceived = text; watchBuild()
  const t = joinPieces(pieces), done = pieces.some(b => b.done)
  // If the page was opened later or the model is already open, the build is not replayed
  if (done && (first || !build)) try {
    const q = prepareScene(t)
    if (!build && physics(q) === physics(s)) { const k = selected; s = q; scenes.set(q.id, q); $('heading').textContent = s.title; recompute(); drawPanel(); drawChips(); selected = k; draw() } else addScene(t)
    return
  } catch (e) { console.warn(e.message) }
  build ??= { placed: [], shown: new Set() }
  Object.assign(build, { t, done, q: draft(t) })
  showBuild(); $('heading').textContent = String(t.title ?? 'New problem').slice(0, 80)
  const found = [...(t.given ?? []), ...(t.assumptions ?? [])]
  $('info').replaceChildren(...(found.length ? [h('details', { open: true }, h('summary', {}, 'Problem and data as read'), h('ul', {}, found.map(x => h('li', {}, String(x)))))] : []))
  if (build.q) { sysView?.frame(build.q.s, build.q.r, null, !!build.framed); build.framed = true }
  clearTimeout(build.timer); place()
}
function showBuild() {
  document.body.classList.add('building'); for (const k of ['reset', 'diagram', 'plot', 'warning', 'hint']) $(k).hidden = true
  diagramOpen = false; $('chips').replaceChildren(); $('forces').replaceChildren(); setStatus('Claude is building the model')
}
const itemId = o => o.k + (o.n ?? '')
function place() {
  const K = build, queue = K.q?.items.filter(o => !K.placed.includes(itemId(o))) ?? [], o = queue[0]
  if (o) K.placed.push(itemId(o))
  if (K.q) drawDraft(o)
  if (o?.title && !K.shown.has(o.k)) { K.shown.add(o.k); for (const e of $('steps').children) e.className = e.className.replace(' fresh', ''); const e = y('li', o.title, { class: o.kind + ' fresh' }); $('steps').append(e); e.scrollIntoView({ block: 'nearest' }) }
  if (o) { K.timer = setTimeout(place, K.done ? Math.min(130, 1200 / queue.length) : Math.min(420, 3000 / queue.length)); return }
  for (const e of $('steps').children) e.className = e.className.replace(' fresh', '')
  if (!K.done) return
  try { addScene(K.t) } catch (e) { console.warn(e.message); if (build) setStatus('Claude is making final corrections') }
}
function drawDraft(fresh) {
  const q = upTo(build.q, build.q.items.filter(o => build.placed.includes(itemId(o)))), saved = [s, cs, r, forceScale, loadScale]
  s = cs = q.s; r = q.r; forceScale = 1.45 / largestForce(build.q.r); loadScale = 1.05 / Math.max(1e-9, ...build.q.r.knowns.filter(l => l.spread).flatMap(l => [Math.abs(l.spread.a), Math.abs(l.spread.b)]))
  try { const c = arrows(Object.keys(s.bodies), true); for (const o of [...c.arrows, ...c.spreadLoads, ...c.moments]) o.grab = o.slide = null; sysView?.draw(cs, r, { ...c, fresh }) } finally { [s, cs, r, forceScale, loadScale] = saved }
}
function endDraft() {
  if (!build) return
  clearTimeout(build.timer); clearTimeout(watchdog); build = null; document.body.classList.remove('building')
  try { $('hint').hidden = !!localStorage.getItem('st3m:dragged') } catch { /* none */ }
}

// --- Arrows --------------------------------------------------------------
const centerOf = b => { const ps = actionsOn(r, b).filter(e => e.t.r).map(e => e.t.r); return ps.length ? mul(ps.reduce(add, [0, 0, 0]), 1 / ps.length) : [0, 0, 0] }
const isLine = c => ['link', 'cable', 'rope'].includes(c.type)
const momentUnit = () => forceUnit() + '·' + lengthUnit()

/** Can the load slide along the straight part it sits on? */
function slidePath(l) {
  const p = l.at; if (typeof p !== 'string' || bodyOf(s, l.body).type !== 'rigid') return null
  if (s.connections.some(c => [c.at, c.from, c.to].includes(p) || c.route?.includes(p) || c.pulls?.some(q => q.at === p || q.toward === p))) return null
  if ((s.loads ?? []).filter(q => q.at === p || q.from === p || q.to === p).length > 1) return null
  const sh = bodyOf(s, l.body).shape, paths = []
  const extra = ps => { for (let i = 1; i < ps.length; i++) paths.push([ps[i - 1], ps[i]]) }
  if (sh?.length) { for (const q of sh) for (const k in q) if (JSON.stringify(q[k]).includes(`"${p}"`)) return null; for (const q of sh) for (const k of ['bar', 'cyl']) if (q[k]) extra(q[k].map(x => typeof x === 'string' ? r.P[x] : null)) }
  else { const t = actionsOn(r, l.body).filter(e => !e.known && e.t.r).map(e => e.t.r); let best = null; for (const a of t) for (const b of t) if (!best || len(sub(a, b)) > len(sub(...best))) best = [a, b]; if (best) paths.push(best) }
  const P = r.P[p], seg = paths.filter(([a, b]) => a && b && len(sub(a, b)) > 1e-9 && len(cross(sub(P, a), sub(b, a))) < 1e-6 * len(sub(b, a)) ** 2 && dot(sub(P, a), sub(P, b)) < 1e-9)
  return seg.length ? { title: p, seg } : null
}
function arrows(bodies, isSystem) {
  const out = [], mom = [], spreads = []
  for (const e of actionsOn(r, bodies)) {
    if (isSystem && !e.known && !['force', 'moment'].includes(e.con.type)) continue
    const par = bodyOf(s, e.t.body).type === 'particle' && (isSystem || concurrent(r, e.t.body)), title = e.known ? O.loadLabel(e.load) : O.symbolOf(e.u), key = e.known ? e.key : e.con.id
    const i = e.known ? (cs.loads ?? []).indexOf(e.load) : -1
    if (e.spread) { spreads.push({ ...e.spread, title: `${title} ${O.formatNumber(len(e.t.F))} ${forceUnit()}`, key, scaleBy: loadScale, grab: true }); continue }
    if (e.t.M && !e.t.F) {
      const v = e.known ? len(e.t.M) : e.value * len(e.t.M); if (Math.abs(v) < 1e-9) continue
      mom.push({ p: e.t.r ?? centerOf(e.t.body), ax: e.t.M, sign: Math.sign(v), title: `${title} ${O.formatNumber(Math.abs(v))} ${momentUnit()}`, key, grab: !!e.known, kind: e.known || e.con.type === 'moment' ? 'load' : 'reaction' }); continue
    }
    const v = e.known ? 1 : e.value, m = Math.abs(v) * len(e.t.F), hangs = !!(e.load?.hang || e.load?.cable)
    if (m < 1e-7 / forceScale && !e.known) continue
    const direction = m > 1e-12 ? mul(e.t.F, Math.sign(v)) : lastDir[key] ?? [0, -1, 0]
    const into = e.known ? !(hangs || par) : isLine(e.con) ? v < 0 : !(par && !isSystem)
    const same = e.known && (hangs || par) ? false : into
    out.push({ p: e.t.r, F: direction, reach: m * forceScale, title: `${title} ${O.formatNumber(m)} ${forceUnit()}`, key, into: same, kind: e.known || e.con.type === 'force' ? 'load' : isLine(e.con) ? (v < 0 ? 'compression' : 'tension') : 'reaction', grab: e.known, hanging: hangs, cable: isSystem && e.known && e.load.cable ? { body: e.t.body, length: e.load.cable, anchored: e.load.anchored, side: e.load.side } : null, pinForce: !e.known && /^f[xyz]$/.test(e.comp), slide: e.known && !hangs ? slidePath(s.loads[i]) : null })
  }
  // A load arrow comes from the side where it does not cover a member. It does not switch sides while being dragged.
  const drawn = [bodies].flat().flatMap(b => skeleton(cs, r, b).lines).concat(s.connections.filter(c => ['link', 'cable'].includes(c.type) && (isSystem || bodies.includes(c.a) && bodies.includes(c.b))).map(c => [c.from, c.to].map(p => typeof p === 'string' ? r.P[p] : [0, 1, 2].map(i => evaluate(p[i] ?? 0, r.scope)))))
  for (const o of out) if (o.grab && !o.hanging) { const d = mul(o.F, o.into ? -1 : 1), k = (isSystem ? 's' : 'c') + selected + o.key; if (dragging && k in sides) o.into = sides[k]; else if (overlaps(drawn, o.p, d) && !overlaps(drawn, o.p, mul(d, -1))) o.into = !o.into; sides[k] = o.into }
  // In the free body the arrow of a pin force stays outside the line of the part if it fits
  if (!isSystem) {
    const bodyLines = groupSkeleton(cs, r, bodies).lines, corners = bodyLines.flat(), size = Math.max(0, ...corners.map(p => len(sub(p, corners[0])))), outward = o => mul(o.F, o.into ? -1 : 1), taken = out.filter(o => !o.pinForce)
    for (const o of out.filter(q => q.pinForce)) {
      const score = into => { const d = outward({ ...o, into }); return (overlaps(bodyLines, o.p, d) ? 1 : 0) + (taken.some(q => len(sub(q.p, o.p)) < 1e-9 && dot(outward(q), d) > .95 * len(q.F) * len(d)) ? 2 : 0) + (out.some(q => { const v = sub(q.p, o.p), L = len(v); return L > 1e-9 && L < .75 * size && dot(v, d) > .95 * L * len(d) }) ? .5 : 0) }
      if (score(!o.into) < score(o.into)) o.into = !o.into
      o.aside = overlaps(bodyLines, o.p, outward(o)); taken.push(o)
    }
    // A load arriving at the same point from the same side is attached by its tail instead of its tip
    for (const o of out) if (o.grab && !dragging && taken.some(q => q !== o && len(sub(q.p, o.p)) < 1e-9 && dot(outward(q), outward(o)) > .95 * len(q.F) * len(o.F))) o.into = !o.into
  }
  return { arrows: out, moments: mom, spreadLoads: spreads }
}
const lastDir = {}, sides = {}
let dragging = false

// --- Drawing -------------------------------------------------------------
const memberSet = () => new Set(O.membersOf(s, selected))
function frameFree(keep) { freeView?.frame(cs, r, memberSet(), keep) }
function draw() {
  const K = memberSet(), whole = selected === '*', E = actionsOn(r, [...K])
  const selectionRings = whole ? [] : E.filter(e => !e.known && e.t.r).map(e => ({ p: e.t.r, key: e.con.id, kind: isLine(e.con) ? e.value < 0 ? 'compression' : 'tension' : 'reaction' }))
  let ks = null
  if (diagramOpen && cut !== null) { const q = s.diagrams[0], n = p => typeof p === 'string' ? r.P[p] : p, a = n(q.from), b = n(q.to), u = mul(sub(b, a), 1 / len(sub(b, a))); ks = { p: add(a, mul(u, cut)), u } }
  sysView?.draw(cs, r, { selected: whole ? null : K, ...arrows(Object.keys(s.bodies), true), rings: selectionRings, cut: ks, editable })
  freeView?.draw(cs, r, { iso: K, ...arrows([...K], false), editable })
  $('warning').hidden = !warnings; $('warning').textContent = warnings ?? ''
  document.body.classList.toggle('broken', !!warnings && !stuck)
  $('reset').hidden = !(Object.values(edits).some(x => Object.keys(x).length) || Object.entries(defaults(s)).some(([k, v]) => vals[k] !== v))
  updateSliders(); drawForces(E)
  if (diagramOpen) drawDiagram()
}

/** Once a load has been pulled by hand, the slider that drives it no longer holds. */
const byHand = k => (s.loads ?? []).some((l, i) => (loadId(l, i) in edits.forces || loadId(l, i) in edits.ratio || loadId(l, i) in edits.mom) && [...(l.force ?? []), ...[l.moment].flat(), l.w0, l.w1].some(x => variables(x).includes(k))) || Object.keys(edits.points).some(n => s.points[n].some(x => variables(x).includes(k)))
function updateSliders() { for (const o of $('info').querySelectorAll('.value')) { const k = o.dataset.k, e = byHand(k); o.textContent = e ? 'set by hand' : O.formatNumber(vals[k]) + ' ' + (s.params[k].unit ?? ''); o.className = e ? 'value manual' : 'value edit' } }

const REASON = { pin: 'Stops sliding, allows rotation', roller: 'Pushes only, square to the surface', cable: 'Pulls only, along its own line', rope: 'Pulls only, along its own line', link: 'Pulls or pushes along its own line only', fixed: 'Stops both sliding and rotation', bearing: 'Holds only square to its axis', force: 'Unknown force', moment: 'Unknown moment' }
/** The sign of a component refers to the part on screen: on the other part the arrow flips, and so does the sign. */
const signedValue = x => /^[fm][xyz]$/.test(x.comp) ? x.value * (x.t.F ?? x.t.M).reduce((a, b) => a + b, 0) : x.value
/** What does each arrow of the free body stand for? */
function drawForces(E) {
  const g = new Map()
  for (const e of E) { const k = e.known ? e.key : e.con.id; if (!g.has(k)) g.set(k, []); g.get(k).push(e) }
  // A moment the problem asks for is not an arrow on screen, so it gets a line of its own
  const asked = r.answers.filter(q => q.momentOf !== undefined).map(q => h('li', { class: 'asked' }, y('b', q.name), h('span', {}, `${O.formatNumber(q.value)} ${q.unit}`), h('small', {}, 'Asked in the problem')))
  $('forces').replaceChildren(...asked, ...[...g].map(([k, rowItems]) => {
    const e = rowItems[0], c = e.con, found = new Map(rowItems.map(x => [x.known ? x.key : x.u.key, x]))
    const value = [...found.values()].map(x => { const m = !x.t.F, v = x.known ? len(x.t.F ?? x.t.M) : signedValue(x); return [`${x.known ? O.loadLabel(x.load) : O.symbolOf(x.u)} = `, `${O.formatNumber(v)} ${m ? momentUnit() : forceUnit()}`, x.known] })
    const extra = c?.type === 'link' && Math.abs(e.value) > 1e-9 ? (e.value > 0 ? ', pulling now' : ', pushing now') : ''
    return h('li', { 'data-key': k, class: e.known ? 'load' : c && isLine(c) ? e.value < 0 ? 'compression' : 'tension' : 'reaction', onpointerenter: () => highlight(k), onpointerleave: () => highlight(null) }, h('b', {}, e.known ? e.load.name ?? 'Load' : O.title(c)), h('span', {}, value.map(([a, b, isKnown], i) => [i ? ', ' : '', y('span', a), isKnown ? h('button', { type: 'button', class: 'edit', title: 'Change this value', onclick: ev => edit({ what: 'load', id: k }, ev.currentTarget) }, b) : b])), h('small', {}, e.known ? e.spread ? 'Given distributed load; the number is its resultant' : 'Given load' : REASON[c.type] + extra))
  }))
}
function highlight(k) { sysView?.highlight(k); freeView?.highlight(k); for (const e of $('forces').children) e.classList.toggle('lit', !!k && e.dataset.key === k) }

function drawChips() {
  const S = O.selectable(s)
  $('chips').replaceChildren(...S.map(k => h('button', { type: 'button', 'aria-pressed': String(k === selected), onclick: () => select(k) }, O.bodyName(s, k))))
  $('chips').hidden = S.length < 2
}
function select(k) { if (k === selected || build) return; selected = k; drawChips(); frameFree(); freeView?.recenter(on()); draw(); $('chips').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); saveProgress() }

// --- Bottom left: problem and dimensions --------------------------------
function drawPanel() {
  const img = typeof s.image === 'string' && /^(data:image\/(png|jpeg|webp|gif);|\/_blob\/)/.test(s.image) ? h('img', { src: s.image, alt: 'Photo of the problem' }) : null
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && (p.min !== undefined || p.label)), found = [...(s.given ?? []), ...(s.assumptions ?? [])]
  $('info').replaceChildren(...[
    ps.length > 0 && h('div', { class: 'sliders' }, ps.map(([k, p]) => {
            return h('div', { class: 'slider' }, h('label', { for: 'p-' + k }, p.label ?? k), h('button', { type: 'button', class: 'value edit', 'data-k': k, title: 'Change this value', onclick: e => edit({ what: 'param', id: k }, e.currentTarget) }), p.min !== undefined && h('input', { id: 'p-' + k, type: 'range', min: Math.min(p.min, vals[k]), max: Math.max(p.max, vals[k]), step: p.step ?? 'any', value: vals[k], oninput: e => {
        const before = vals[k]; vals[k] = +e.target.value
        // A slider takes back the load it drives from its hand-set state
        releaseBound(k)
        try { recompute() } catch (err) { vals[k] = before; stuck = true; warnings = err.message }
        draw(); saveProgress()
      } }))
    })),
    (s.question || img || found.length) && h('details', { open: single }, h('summary', {}, 'Problem and data as read'), s.question && h('p', {}, s.question), img, found.length > 0 && h('ul', {}, found.map(t => h('li', {}, t)))),
  ].filter(Boolean))
  $('diagram').hidden = !s.diagrams?.length; $('diagram').setAttribute('aria-pressed', String(diagramOpen)); $('plot').hidden = !diagramOpen
}

// --- Typing over a number ------------------------------------------------
function releaseBound(k) {
  ;(s.loads ?? []).forEach((l, i) => { if ([...(l.force ?? []), ...[l.moment].flat(), l.w0, l.w1].some(x => variables(x).includes(k))) for (const a of [edits.forces, edits.ratio, edits.mom]) delete a[loadId(l, i)] })
  for (const n in edits.points) if (s.points[n].some(x => variables(x).includes(k))) delete edits.points[n]
}
/** Name, value and unit of the clicked number, and how it takes a new value. */
function target({ what, id }) {
  if (what === 'param') return { title: s.params[id].label ?? id, unit: s.params[id].unit ?? '', value: vals[id], write: v => { vals[id] = v; releaseBound(id) } }
  if (what === 'dim' || what === 'angle') {
    const ang = what === 'angle', now = cs[ang ? 'angles' : 'dims'][id], o = ang ? { ...now, from: s.angles[id].from, to: s.angles[id].to } : now, f = v => ang ? D.angleValue(cs, v, o) : D.dimLength(cs, v, o)
    return { title: ang ? 'Angle' : 'Dimension', unit: ang ? '°' : lengthUnit(), value: ang ? D.angleValue(cs, r.vals, now) : f(r.vals), write: v => {
      if (v <= 0 || ang && v >= 180) throw Error(ang ? 'Type an angle between 0 and 180.' : 'Type a dimension greater than zero.')
      const k = D.driverOf(s, r.vals, f)
      if (k) { vals[k] = D.findParam(r.vals, k, f, v); return releaseBound(k) }
      const q = D.makeShift(cs, r.vals, o, v); edits.shifts.push(q); for (const n in edits.points) edits.points[n] = D.shiftPoint(q, edits.points[n])
    } }
  }
  const e = r.knowns.find(q => q.id === id), l = e.load, t = e.parts[0], i = cs.loads.indexOf(l), original = s.loads[i], M = !t.F, F = t.F ?? t.M, m = len(F), title = l.name ?? O.loadLabel(l)
  const bound = [...(original.force ?? []), ...[original.moment].flat()].flatMap(variables).find(k => k in vals && Math.abs(vals[k] - m) < 1e-9 * Math.max(1, m))
  return { title: e.spread ? title + ', resultant' : title, unit: M ? momentUnit() : forceUnit(), value: m, write: v => {
    if (bound && v >= 0) { vals[bound] = v; return releaseBound(bound) }
    if (e.spread) { if (v <= 0) throw Error('Type a value greater than zero.'); edits.ratio[id] = (edits.ratio[id] ?? 1) * v / m; return }
    const direction = m > 1e-12 ? mul(F, 1 / m) : lastDir[id] ?? (M ? [0, 0, 1] : [0, -1, 0]); if (v) lastDir[id] = direction
    if (M) edits.mom[id] = s.dim === 2 ? direction[2] * v : mul(direction, v); else edits.forces[id] = mul(direction, v)
  } }
}
let openEdit = null
function edit(what, el) {
  if (build || !r) return
  const q = target(what), b = el.getBoundingClientRect(), k = $('editor'), g = $('editor-value')
  openEdit = { q, first: D.toInput(q.value) }
  subscript($('editor-name'), ''); $('editor-name').textContent = q.title; $('editor-unit').textContent = q.unit; $('editor-error').textContent = ''; g.value = openEdit.first
  k.hidden = false; k.style.left = Math.max(8, Math.min(innerWidth - k.offsetWidth - 8, b.left + b.width / 2 - k.offsetWidth / 2)) + 'px'; k.style.top = Math.max(8, Math.min(innerHeight - k.offsetHeight - 8, b.top - 10)) + 'px'
  g.focus(); g.select()
}
function closeEdit() { openEdit = null; $('editor').hidden = true }
function applyEdit(silent) {
  if (!openEdit) return
  const { q, first } = openEdit, text = $('editor-value').value; if (text.trim() === first) return closeEdit()
  const backup = [structuredClone(edits), { ...vals }]
  try { q.write(D.parseNumber(text, q.unit)); recompute() } catch (e) { [edits, vals] = backup; recompute(); if (silent) return closeEdit(); $('editor-error').textContent = e.message; $('editor-value').select(); return }
  closeEdit(); dismissHint(); rescale(false); drawPanel(); sysView?.frame(cs, r, null, true); frameFree(true); draw(); saveProgress()
}

// --- Dragging ------------------------------------------------------------
const roundTo = (x, a) => Math.round(x / a) * a
const dismissHint = () => { $('hint').hidden = true; try { localStorage.setItem('st3m:dragged', '1') } catch { /* none */ } }
const handlers = {
  edit,
  onHover: highlight, select: k => build || select(O.selectable(s).find(q => q === k) ?? selected),
  dragStart: () => { dragging = true; dismissHint() },
  dragEnd: () => { dragging = false; draw(); saveProgress() },
  pull(what, id, a, dist) {
    const backup = structuredClone(edits)
    if (what === 'tip') {
      let m = roundTo(dist / forceScale, dragStep), F = a
      if (s.dim === 2 && m > 0) { const t = Math.atan2(a[1], a[0]) * 180 / Math.PI, b = Math.abs(t - roundTo(t, 90)) < 7 ? roundTo(t, 90) : roundTo(t, 5); F = [Math.cos(b * Math.PI / 180), Math.sin(b * Math.PI / 180), 0].map(x => Math.abs(x) < 1e-12 ? 0 : x) }
      if (m > 0) lastDir[id] = F
      edits.forces[id] = mul(F, m)
    } else if (what === 'point') {
      const l = s.loads.find(q => q.at === id), seg = slidePath(l)?.seg ?? [], g = seg[0] && Math.max(...seg.map(q => len(sub(...q)))) / 40
      let p = a
      if (seg[0]) { const [A, B] = seg.reduce((x, q) => { const f = ([u, v]) => len(cross(sub(a, u), sub(v, u))) / len(sub(v, u)); return f(q) < f(x) ? q : x }), u = mul(sub(B, A), 1 / len(sub(B, A))), st = [1, 2, 5, 10].map(x => x * 10 ** Math.floor(Math.log10(g))).find(x => x >= g); p = add(A, mul(u, Math.min(len(sub(B, A)), Math.max(0, roundTo(dot(sub(a, A), u), st))))) }
      edits.points[id] = p
    } else {
      const l = r.knowns.find(q => q.id === id).spread, sim = Math.max(Math.abs(l.a), Math.abs(l.b)), first = sim / (edits.ratio[id] ?? 1), g = first / 20, st = [1, 2, 5, 10].map(x => x * 10 ** Math.floor(Math.log10(g))).find(x => x >= g)
      edits.ratio[id] = Math.max(.02, roundTo(Math.max(0, a) / loadScale, st) / first)
    }
    try { recompute() } catch { edits = backup; stuck = true; warnings = 'Equilibrium is not possible in this direction. The arrow stayed at its last valid position.' }
    draw()
  },
}

// --- N, V, M diagram -----------------------------------------------------
function drawDiagram() {
  let q; try { q = diagram(cs, r, s.diagrams[0]) } catch (e) { $('plot').textContent = e.message; return }
  const el = $('plot'), W = Math.max(280, el.clientWidth - 32), series = [['V', 'Shear', forceUnit()], ['M', 'Moment', momentUnit()]]
  const addBall = Math.max(1e-9, ...q.pts.map(p => Math.max(Math.abs(p.V), Math.abs(p.M))))
  if (q.pts.some(p => Math.abs(p.N) > addBall * 1e-6)) series.unshift(['N', 'Normal', forceUnit()])
  const ns = 'http://www.w3.org/2000/svg', svgEl = (t, a, x) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (x !== undefined) e.textContent = x; return e }
  const H = 74, L = 8, X = x => L + x / q.L * (W - 2 * L), root = svgEl('svg', { width: W, height: H * series.length + 4, role: 'img', 'aria-label': 'Shear and moment diagram' })
  const c = cut === null ? null : q.at(Math.min(q.L, Math.max(0, cut)))
  series.forEach(([k, title, br], i) => {
    const m = Math.max(1e-9, ...q.pts.map(p => Math.abs(p[k]))), lo = Math.min(0, ...q.pts.map(p => p[k])), hi = Math.max(0, ...q.pts.map(p => p[k])), sp = Math.max(hi - lo, m * .2, 1e-9), y0 = i * H + 20, Y = v => y0 + (hi - v) / sp * (H - 28)
    const e = q.pts.reduce((a, b) => Math.abs(b[k]) > Math.abs(a[k]) + 1e-9 ? b : a)
    root.append(svgEl('path', { class: 'd' + k, d: `M${X(0)} ${Y(0)}` + q.pts.map(p => `L${X(p.x).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('') + `L${X(q.L)} ${Y(0)}Z` }), svgEl('line', { x1: X(0), x2: X(q.L), y1: Y(0), y2: Y(0), class: 'zero' }), svgEl('text', { x: L, y: i * H + 13 }, c ? `${title} ${k} = ${O.formatNumber(c[k])} ${br}` : `${title}, largest ${O.formatNumber(e[k])} ${br} (x = ${O.formatNumber(e.x)} ${lengthUnit()})`))
  })
  if (c) root.append(svgEl('line', { x1: X(c.x), x2: X(c.x), y1: 0, y2: H * series.length, class: 'cutline' }))
  const sl = $('cut') ?? h('input', { id: 'cut', type: 'range', min: 0, step: 'any', 'aria-label': 'Cut position', oninput: e => { cut = +e.target.value; draw() } })
  sl.max = q.L; if (cut === null) sl.value = q.L / 2
  const write = c ? `Cut: x = ${O.formatNumber(c.x)} ${lengthUnit()}` : 'Drag to cut the beam anywhere.'
  if (el.contains(sl)) { el.querySelector('svg').replaceWith(root); el.querySelector('p').textContent = write } else el.replaceChildren(root, sl, h('p', {}, write))
}

// --- Saving and live connection ------------------------------------------
let saveTimer
function saveProgress() {
  if (!db || build) return
  clearTimeout(saveTimer); saveTimer = setTimeout(() => db.doc('progress/last').set({ title: s.title, viewing: O.bodyName(s, selected), changed: !$('reset').hidden, loads: r.knowns.map(l => `${l.load.name ?? l.id}: ${O.formatNumber(len(l.parts[0].F ?? l.parts[0].M))}`), values: [...Object.entries(s.params ?? {}).map(([k, p]) => `${p.label ?? k} = ${O.formatNumber(vals[k])} ${p.unit ?? ''}`.trim()), ...(cs.dims ?? []).map(d => `${[d.from, d.to].map(p => typeof p === 'string' ? p : '·').join('-')} = ${O.formatNumber(D.dimLength(cs, r.vals, d))} ${lengthUnit()}`)], unknowns: r.unknowns.map(u => `${O.symbolOf(u)} = ${O.formatNumber(u.value)}`), warnings }).catch(() => {}), 1200)
}
function addScene(raw, show = true) {
  const q = prepareScene(raw); if (EXAMPLES.some(o => o.id === q.id)) q.id += '-new'
  scenes.delete(q.id); scenes.set(q.id, q)
  if (!single) try { localStorage.setItem('st3m:scenes', JSON.stringify([...scenes.values()].filter(x => !EXAMPLES.includes(x)).slice(-30))) } catch { /* no room */ }
  if (show) openScene(q.id); return q.id
}
function connect() {
  if (!globalThis.claude?.use || embedded) return
  let first = true
  const failed = () => { if (first && build) setStatus('The model could not be loaded. Try refreshing the page.') }
  claude.use('db').then(d => {
    if (!d) return failed()
    db = d
    d.collection('scene').onSnapshot(q => {
      if (first && !q.docs.length && q.metadata?.fromCache) return
      const B = q.docs.map(x => ({ ...x.data(), order: parseFloat(x.id) || 0 })).sort((a, b) => a.order - b.order)
      try { received(B, first) } catch (e) { console.warn(e.message) } first = false
    }, failed)
  }).catch(failed)
}

// --- Buttons -------------------------------------------------------------
const on = () => $('front').getAttribute('aria-pressed') === 'true'
$('picker').onchange = e => openScene(e.target.value)
$('front').onclick = e => { e.currentTarget.setAttribute('aria-pressed', String(!on())); sysView?.recenter(on()); freeView?.recenter(on()) }
$('reset').onclick = () => { resetEdits(); rescale(); drawPanel(); sysView?.frame(cs, r, null, true); frameFree(true); draw(); saveProgress() }
$('editor').onsubmit = e => { e.preventDefault(); applyEdit() }
$('editor-value').onblur = () => applyEdit(true)
$('editor-value').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); closeEdit() } }
$('diagram').onclick = () => { diagramOpen = !diagramOpen; if (!diagramOpen) cut = null; drawPanel(); draw() }
$('add').onclick = () => { $('import-error').textContent = ''; $('importer').showModal() }
$('close').onclick = () => $('importer').close()
$('import').onclick = () => { const t = $('json').value; try { addScene(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); $('json').value = ''; $('importer').close() } catch (e) { $('import-error').textContent = e instanceof SyntaxError ? 'This is not a valid scene text.' : e.message } }
$('file').onchange = async e => { const f = e.target.files[0]; if (f) $('json').value = await f.text(); e.target.value = '' }
$('copy').onclick = async () => { const q = structuredClone(s); delete q.image; const t = JSON.stringify(q); try { await navigator.clipboard.writeText(t); $('import-error').textContent = 'Copied the open scene.' } catch { $('json').value = t; $('json').select() } }

sysView = createView($('system'), { ...handlers, onRotate: p => freeView?.matchView(p) })
freeView = sysView && createView($('free'), { ...handlers, freeBody: true, onRotate: p => sysView?.matchView(p) })
if (!sysView) { $('system').textContent = 'Your browser does not support 3D drawing.' }
try { $('hint').hidden = !!localStorage.getItem('st3m:dragged') } catch { /* none */ }
if (!single) try { for (const q of JSON.parse(localStorage.getItem('st3m:scenes') ?? '[]')) try { const v = prepareScene(q); scenes.set(v.id, v) } catch { /* old record */ } } catch { /* nothing saved */ }
if (build) { showBuild(); watchBuild() } else if (embedded) try { addScene(embedded) } catch (e) { showBuild(); setStatus('This scene could not be opened: ' + e.message) } else openScene(EXAMPLES[0].id)
globalThis.claude?.hot?.snapshot?.(() => s && !build ? { scene: s, selected, edits, vals } : null)
globalThis.claude?.hot?.ready?.(d => { if (d?.scene) try { addScene(d.scene); edits = { ...edits, ...d.edits }; vals = { ...vals, ...d.vals }; recompute(); selected = d.selected; drawChips(); drawPanel(); frameFree(true); draw() } catch { /* the page reopens the scene from the database */ } })
new ResizeObserver(() => { if (diagramOpen) drawDiagram() }).observe($('plot'))
globalThis.__st3m = { sysView, freeView, state: () => ({ selected, warnings, building: !!build, vals, answers: r && Object.fromEntries(r.unknowns.map(u => [u.key, u.value])) }) }
connect()
