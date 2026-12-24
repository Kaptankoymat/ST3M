import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { joinPieces } from '../src/memory.mjs'
import { draft, upTo } from '../src/draft.mjs'
import { solveScene } from '../src/solver.mjs'

const root = fileURLToPath(new URL('..', import.meta.url)), readJson = f => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8'))
/** Splits a scene into three pieces, as the skill does. */
const cutUp = s => {
  const { points, bodies, dim, up, units, title, given, params, solve, parts, id, connections, scenery, ...done } = s
  return [{ dim, up, units, title, given, params, solve, parts, points, bodies }, { connections, scenery }, { ...done, done: true }].map((b, i) => JSON.parse(JSON.stringify({ ...(i ? {} : { id }), order: i + 1, ...b })))
}
test('Pieces add up to the original scene, whatever order they arrive in', () => {
  for (const f of readdirSync(join(root, 'examples'))) {
    const s = readJson(f), t = joinPieces(cutUp(s).reverse())
    assert.deepEqual(t, s, f); assert.deepEqual(solveScene(t).answers.map(c => c.value), solveScene(s).answers.map(c => c.value))
  }
})
test('Every intermediate stage can be drawn', () => {
  for (const f of readdirSync(join(root, 'examples'))) {
    const B = cutUp(readJson(f))
    for (let i = 1; i <= 3; i++) { const q = draft(joinPieces(B.slice(0, i))); assert.ok(q, f); for (let n = 0; n <= q.items.length; n++) upTo(q, q.items.slice(0, n)) }
    const q = draft(joinPieces(B)), s = readJson(f)
    assert.equal(q.s.connections.length, s.connections.length); assert.equal(q.s.loads.length, (s.loads ?? []).length); assert.equal(Object.keys(q.s.bodies).length, Object.keys(s.bodies).length)
  }
})
test('A missing or broken item waits alone', () => {
  assert.equal(draft({}), null); assert.equal(draft({ points: { A: ['L', 0] } }), null)
  const q = draft({ dim: 2, points: { A: [0, 0], B: [1, 0], C: ['none', 0] }, bodies: { k: { type: 'rigid', shape: [{ bar: ['A', 'B'] }, { bar: ['A', 'C'] }, { part: 'missing-part', at: 'A' }] }, z: 5 }, connections: [{ id: 'A', type: 'pin', at: 'A', a: 'k' }, { id: 'D', type: 'pin', at: 'D', a: 'k' }], loads: [{ body: 'k', at: 'B', force: [0, 'F'] }, { body: 'k', at: 'B', force: [0, -1] }] })
  assert.deepEqual([Object.keys(q.s.points), q.s.bodies.k.shape.length, q.s.connections.map(c => c.id), q.s.loads.length], [['A', 'B'], 1, ['A'], 1])
})
test('prepare reads the pieces listed from the page and turns a scene file into a single piece', () => {
  const d = mkdtempSync(join(tmpdir(), 'st3m-')), s = { ...readJson('3-crane.json'), id: 'test-crane' }, f = join(d, 'scene.txt'), runCli = g => execFileSync('node', [join(root, 'dist/statics.mjs'), 'prepare', g, join(d, 'work')], { encoding: 'utf8' })
  writeFileSync(f, ['{"notice":"n","count":3}', ...cutUp(s).map(({ order, ...b }) => JSON.stringify({ notice: 'n', id: String(order), data: b, version: 1 }))].join('\n'))
  const c = runCli(f); assert.match(c, /OK: Workshop crane/); assert.doesNotMatch(c, /PROBLEM PAGE/); assert.equal(JSON.parse(readFileSync(join(d, 'work/full-scene.json'))).id, 'test-crane')
  const g = join(d, 'diff.json'); writeFileSync(g, JSON.stringify({ base: 'triangular-load-beam', id: 'new-beam', title: 'New beam', params: { P: 20 } }))
  assert.match(runCli(g), /scene\/1 {2}←/); const b = JSON.parse(readFileSync(join(d, 'work/piece.json'))); assert.equal(b.done, true); assert.equal(b.params.P.value, 20)
})
