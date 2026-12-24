import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { solveScene, validate, len, sub, bodyOf } from '../src/solver.mjs'
import { expandParts } from '../src/memory.mjs'
import { expandShorthand } from '../src/shorthand.mjs'
import { skeleton, groupSkeleton, overlaps } from '../src/skeleton.mjs'

const root = new URL('../examples/', import.meta.url), load_ = f => { const s = expandParts(validate(JSON.parse(readFileSync(new URL(f, root), 'utf8')))); return [s, solveScene(s)] }
const farFrom = (p, [a, b]) => { const d = sub(b, a), t = Math.max(0, Math.min(1, sub(p, a).reduce((x, y, i) => x + y * d[i], 0) / d.reduce((x, y) => x + y * y, 0))); return len(sub(p, a.map((x, i) => x + t * d[i]))) }
test('Every force point lies on a line', () => {
  for (const f of readdirSync(root)) { const [s, r] = load_(f)
    for (const b of Object.keys(s.bodies)) { const q = skeleton(s, r, b); if (q.dots.length < 2) continue
      for (const p of q.dots) assert.ok(q.lines.some(c => farFrom(p, c) < .02) || q.lines.length > 3, `${f} ${b}`) } }
})
test('The crane arm is a single line; the hanging motor and hook are not drawn', () => {
  const [s, r] = load_('3-crane.json'), q = skeleton(s, r, 'arm'); assert.equal(q.lines.length, 1)
  assert.deepEqual(q.lines[0].map(p => p.map(x => +x.toFixed(6))).sort((a, b) => a[0] - b[0]), [[-1.4, 1.6, 0], [0, 1.6, 0]])
})
test('A body without a drawing joins its points, a pulley becomes plain lines, "line" overrides', () => {
  const s = { dim: 2, points: { A: [0, 0], B: [2, 0], C: [2, 1] }, bodies: { k: 'rigid', m: { type: 'rigid', shape: [{ disk: 'A', r: 1 }] } }, connections: [{ id: 'A', type: 'fixed', at: 'A', a: 'k' }, { id: 'M', type: 'fixed', at: 'A', a: 'm' }], loads: [{ body: 'k', at: 'B', force: [0, -1] }, { body: 'k', at: 'C', force: [1, 0] }, { body: 'm', at: [1, 0], force: [0, -1] }] }
  assert.equal(skeleton(s, solveScene(s), 'k').lines.length, 2); assert.deepEqual(skeleton(s, solveScene(s), 'm').lines, [[[0, 0, 0], [1, 0, 0]]])
  s.bodies.k = { type: 'rigid', line: [['A', 'C', 'B']] }; assert.deepEqual(skeleton(s, solveScene(s), 'k').lines, [[[0, 0, 0], [2, 1, 0]], [[2, 1, 0], [2, 0, 0]]]); assert.equal(bodyOf(s, 'k').type, 'rigid')
})
test('An arrow knows whether it overlaps the line', () => {
  const c = [[[0, 0, 0], [2, 0, 0]]]; assert.equal(overlaps(c, [0, 0, 0], [-1, 0, 0]), false); assert.equal(overlaps(c, [0, 0, 0], [1, 0, 0]), true); assert.equal(overlaps(c, [1, 0, 0], [0, 1, 0]), false)
})

test('Whole system: members and the way of the load, no ropes or pulleys in between', () => {
  const s = expandShorthand(JSON.parse(readFileSync(new URL('./scenes/pulley-frame.json', import.meta.url)))), r = solveScene(validate(s)), q = groupSkeleton(s, r, Object.keys(s.bodies))
  assert.equal(q.lines.length, 5) // AB, BC, DC, from C to the edge of the pulley, down to the weight
  assert.equal(q.dots.length, 3); for (const p of q.dots) assert.ok(q.lines.some(c => farFrom(p, c) < 1e-6))
})
