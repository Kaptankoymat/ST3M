import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { solveScene, defaults, verify } from '../src/solver.mjs'
import * as D from '../src/edit.mjs'

const readJson = f => JSON.parse(readFileSync(new URL('../examples/' + f, import.meta.url), 'utf8')), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`)
/** Changes a dimension the way the screen does. */
function changeDim(s, i, v) {
  const vals = solveScene(s).vals, d = s.dims[i], f = x => D.dimLength(s, x, d), k = D.driverOf(s, vals, f)
  const q = k ? s : D.applyShifts(s, [D.makeShift(s, vals, d, v)], vals), w = k ? { ...defaults(s), [k]: D.findParam(vals, k, f, v) } : defaults(s), r = solveScene(q, w)
  assert.ok(verify(q, r).ok); near(D.dimLength(q, r.vals, q.dims[i]), v); return { k, q, r }
}
test('A typed number is read in English and European formats, with a unit or as an expression', () => {
  for (const [t, v] of [['1,471.5', 1471.5], ['1,471', 1471], ['0,125', .125], ['12,5', 12.5], ['12.5', 12.5], ['1.471,5', 1471.5], ['1.234.567', 1234567], ['300 N', 300], ['28*g', 28 * 9.81], ['−4', -4], ['0,5+0,25', .75]]) near(D.parseNumber(t, 'N'), v)
  for (const t of ['', 'abc', '1/0', '5 apples', 'constructor']) assert.throws(() => D.parseNumber(t, 'N'))
  for (const v of [1471.5, .05, -3, 12345.678]) near(D.parseNumber(D.toInput(v)), v)
})
test('A dimension tied to a slider moves the slider, a fixed one moves the points', () => {
  const v = readJson('3-crane.json'); assert.equal(changeDim(v, 0, 1.8).k, 'L')
  // With a 2 m post the distance between C and the cylinder stays 0.9 m: neither the cylinder force nor the fixed-end moment changes
  const a = solveScene(v), { k, r } = changeDim(v, 1, 2); assert.equal(k, null); near(r.scope['AB.T'], a.scope['AB.T']); near(r.P.C[1] - r.P.B[1], .9); near(r.P.C[1] - r.P.D[1], 2)
  // The triangular load stretches with the beam: 5 + 4·8/2
  const c = changeDim(readJson('2-beam.json'), 1, 8); near(c.r.scope['A.fy'] + c.r.scope['B.N'], 21)
  const truss = changeDim(readJson('4-truss.json'), 3, 5); assert.equal(truss.k, 'h')
})
test('A length that comes out of the solution cannot be typed', () => {
  const s = readJson('1-spring-lamp.json'), vals = solveScene(s).vals
  assert.equal(D.driverOf(s, vals, x => D.dimLength(s, x, { from: [0, 0], to: 'A' })), false); assert.equal(D.driverOf(s, vals, x => D.angleValue(s, x, s.angles[0])), 'a')
})
test('A shifted point takes its drawing along', () => {
  const s = { dim: 3, points: { A: [0, 0, 0], C: [0, .6, 0] }, bodies: { k: { type: 'rigid', shape: [{ box: [0, .3, 0], size: [.05, .6, .03] }, { cyl: [[0, .6, -.1], [0, .6, .1]] }, { cyl: [[0, 0, -.1], [0, 0, .1]] }] } }, connections: [{ id: 'A', type: 'fixed', at: 'A', a: 'k' }], loads: [{ body: 'k', at: 'C', force: [0, 0, 10] }], dims: [{ from: 'A', to: [0, .6, 0] }] }
  const q = D.applyShifts(s, [D.makeShift(s, {}, s.dims[0], .8)], {}), h = q.bodies.k.shape, r = solveScene(q)
  near(D.dimLength(q, {}, q.dims[0]), .8); near(h[0].size[1], .8); near(r.P.C[1] - r.P.A[1], .8); near(Math.abs(r.scope['A.mx']), 8)
})

test('An angle measured to a force follows the force when it is turned by hand', () => {
  const s = JSON.parse(readFileSync(new URL('./scenes/hook.json', import.meta.url))), vals = { a: 20, b: 35 }
  const [up, down] = D.followForces(s, vals, { F1: [100, 100, 0] })
  assert.ok(Math.abs(D.angleValue(s, vals, up) - 45) < 1e-9)
  assert.ok(Math.abs(D.angleValue(s, vals, down) - 35) < 1e-9)
  assert.equal(D.followForces(s, vals, {}), s.angles)
})
