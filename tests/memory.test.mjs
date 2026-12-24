import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { advance, mergeScene, expandParts, emptyLibrary } from '../src/memory.mjs'
import { solveScene, validate } from '../src/solver.mjs'

const fresh = id => ({ id, used: [], fresh: [{ id, title: id, kind: 'model', summary: '' }] })
const reuse = (id, m) => ({ id, used: [m], fresh: [] })
const stageOf = (L, id) => L.active.find(e => e.id === id)?.stage ?? (L.archive.some(e => e.id === id) ? 'archive' : null)
const play = (...o) => o.reduce(advance, emptyLibrary())
const filler = (n, extra = 'b') => Array.from({ length: n }, (_, i) => reuse(extra + i, 'none'))

test('A new model lives for 3 problems, then moves to the archive', () => {
  assert.equal(stageOf(play(fresh('a'), ...filler(3)), 'a'), 'fresh')
  assert.equal(stageOf(play(fresh('a'), ...filler(4)), 'a'), 'archive')
})
test('Used within 3 problems, it stays for 10 more', () => {
  for (const n of [0, 1, 2]) assert.equal(stageOf(play(fresh('a'), ...filler(n), reuse('t', 'a')), 'a'), 'warm')
  assert.equal(stageOf(play(fresh('a'), reuse('t', 'a'), ...filler(10)), 'a'), 'warm')
  assert.equal(stageOf(play(fresh('a'), reuse('t', 'a'), ...filler(11)), 'a'), 'archive')
})
test('Used 2 more times within those 10, it becomes permanent', () => {
  assert.equal(stageOf(play(fresh('a'), reuse('t1', 'a'), reuse('t2', 'a')), 'a'), 'warm')
  const L = play(fresh('a'), reuse('t1', 'a'), ...filler(4), reuse('t2', 'a'), ...filler(4, 'c'), reuse('t3', 'a'))
  assert.equal(stageOf(L, 'a'), 'permanent'); assert.equal(stageOf(filler(50, 'd').reduce(advance, L), 'a'), 'permanent')
})
test('A model used from the archive comes back; a correction is not a new problem', () => {
  assert.equal(stageOf(play(fresh('a'), ...filler(8), reuse('t', 'a')), 'a'), 'warm')
  const L = play(fresh('a'), reuse('t', 'a')); assert.deepEqual(advance(advance(L, reuse('t', 'a')), reuse('t', 'a')), L)
})
const beam = JSON.parse(readFileSync(new URL('../examples/2-beam.json', import.meta.url)))
test('Differences are applied to the old model, old text is not carried over', () => {
  const before = JSON.stringify(beam), s = mergeScene(beam, { base: 'triangular-load-beam', id: 'k2', title: 'New', points: { B: [8, 0] }, params: { P: 40, w: null }, loads: [{ id: 'Q', remove: true }], given: ['8 m'] })
  assert.equal(JSON.stringify(beam), before); assert.equal(s.params.P.value, 40); assert.equal(s.params.P.max, 40); assert.equal(s.loads.length, 1); assert.deepEqual(s.given, ['8 m']); assert.equal(s.question, undefined)
  delete s.dims; assert.ok(Math.abs(solveScene(validate(s)).scope['B.N'] - 10) < 1e-9)
})
test('Built-in and custom parts expand', () => {
  const s = { ...beam, parts: { cube: [{ box: [0, -.2], size: [.2, .2, .2] }] }, bodies: { beam: { type: 'rigid', shape: [{ bar: ['A', 'B'] }, { part: 'motor', at: 'C', scale: .5 }, { part: 'cube', at: [1, 0] }] } } }
  const q = expandParts(s).bodies.beam.shape; assert.equal(q.length, 6); assert.ok(q[1].tube[0][0].includes('C.x')); assert.throws(() => expandParts({ ...s, parts: {} }), /cube/)
})
test('Command: two problems in a row, the first model is the base of the second', () => {
  const d = mkdtempSync(join(tmpdir(), 'statics-')), A = fileURLToPath(new URL('../dist/statics.mjs', import.meta.url)), runCli = (...a) => execFileSync('node', [A, ...a], { encoding: 'utf8' })
  const w = (n, x) => { const f = join(d, n); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x)); return f }
  const s = { ...beam, id: 'first-beam', given: ['x'] }
  assert.match(runCli('prepare', w('1.json', s), d), /model\/first-beam/)
  // Output wrapped by the database tool must be readable too
  const L = w('db.txt', '<tag>\n' + JSON.stringify({ data: JSON.parse(readFileSync(join(d, 'library.json'))), id: 'library', version: 1 }) + '\n</tag>')
  const o = runCli('prepare', w('2.json', { base: 'first-beam', id: 'second', title: 'Second', params: { P: 9 }, given: ['9 kN'] }), d, '--library', L)
  assert.match(o, /CARRIED OVER/); assert.doesNotMatch(o, /model\/second/)
  assert.equal(JSON.parse(readFileSync(join(d, 'library.json'))).active.find(e => e.id === 'first-beam').stage, 'warm')
  assert.equal(JSON.parse(readFileSync(join(d, 'piece.json'))).params.P.value, 9)
})
