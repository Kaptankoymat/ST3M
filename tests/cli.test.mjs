import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, cpSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solveScene, validate } from '../src/solver.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), hook = join(root, 'tests/scenes/hook.json')
const run = (...a) => spawnSync('node', [join(root, 'dist/statics.mjs'), ...a], { encoding: 'utf8' })

test('embed writes the scene into the page that the build produces', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'st3m-')), 'page.html'), r = run('embed', hook, join(root, 'dist/statics-workshop.html'), out)
  assert.equal(r.status, 0, r.stderr)
  const m = /<script type="application\/json" id="embedded">(.*?)<\/script>/s.exec(readFileSync(out, 'utf8'))
  assert.equal(JSON.parse(m[1]).id, 'eyebolt')
})

test('A load named after a rope without a drawn rope is reported', () => {
  assert.doesNotMatch(run('check', hook).stdout, /sounds like a rope/)
  const s = JSON.parse(readFileSync(hook)); delete s.loads[0].cable
  const f = join(mkdtempSync(join(tmpdir(), 'st3m-')), 's.json'); writeFileSync(f, JSON.stringify(s))
  assert.match(run('check', f).stdout, /"Upper rope" sounds like a rope/)
})

test('"cable" on a load changes the drawing, not the answer', () => {
  const s = JSON.parse(readFileSync(hook)), plain = structuredClone(s); for (const l of plain.loads) delete l.cable
  assert.deepEqual(solveScene(validate(s)).answers, solveScene(validate(plain)).answers)
  s.loads[0].cable = {}; assert.throws(() => validate(s), /cable/)
})

test('Forces on a bare point: a particle held by a pin gives the opposite of the resultant', () => {
  const r = solveScene(validate({ dim: 2, points: { O: [0, 0] }, bodies: { O: 'particle' }, connections: [{ id: 'R', type: 'pin', at: 'O', a: 'O' }], loads: [{ id: 'P', body: 'O', at: 'O', force: [3, 0] }, { id: 'Q', body: 'O', at: 'O', force: [0, 4] }], ask: [{ name: 'R', expr: 'R.mag' }] }))
  assert.ok(Math.abs(r.answers[0].value - 5) < 1e-9)
})

test('start prints everything in one piece, and only the rules that changed', () => {
  const d = mkdtempSync(join(tmpdir(), 'st3m-')), own = join(d, 'own'), skill = join(root, 'skills/statics-workshop'); cpSync(skill, own, { recursive: true }); cpSync(skill, join(d, 'latest/skills/statics-workshop'), { recursive: true })
  const go = () => spawnSync('node', [join(own, 'scripts/statics.mjs'), 'start', join(d, 'latest')], { encoding: 'utf8' }).stdout, f = join(own, 'SKILL.md'), now = readFileSync(f, 'utf8')
  assert.match(go(), /PAGE IS CURRENT/); writeFileSync(join(own, 'assets/statics-workshop.html'), 'old'); assert.match(go(), /PAGE IS OLDER/)
  // A saved skill gets quotes around its name; that is not a change of the rules
  writeFileSync(f, now.replace('name: statics-workshop', 'name: "statics-workshop"')); let o = go(); assert.doesNotMatch(o, /RULES CHANGED/); assert.match(o, /AFTER THE LAST PIECE/); assert.match(o, /# Scene language/)
  assert.ok(o.length < 24000, `${o.length}: longer output is cut off and costs another step`)
  writeFileSync(f, now.replace(/^- Do not take screenshots.*$/m, '- Old rule.')); o = go(); assert.match(o, /RULES CHANGED[^]*- Do not take screenshots/); assert.ok(o.length < 29000)
})

test('prepare writes nothing for the memory when the scene has a problem', () => {
  const d = mkdtempSync(join(tmpdir(), 'st3m-')), s = JSON.parse(readFileSync(hook)), f = join(d, 's.json'), w = join(d, 'work')
  writeFileSync(f, JSON.stringify({ ...s, ask: [] })); assert.match(run('prepare', f, w).stdout, /PROBLEM/); assert.ok(!existsSync(join(w, 'library-eyebolt.json')) && !existsSync(join(w, 'model-eyebolt.json')))
  writeFileSync(f, JSON.stringify(s)); run('prepare', f, w); assert.ok(existsSync(join(w, 'library-eyebolt.json')) && existsSync(join(w, 'model-eyebolt.json')))
})
