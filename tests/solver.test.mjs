import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { solveScene, verify, validate, diagram } from '../src/solver.mjs'
import * as O from '../src/explain.mjs'
import { evaluate } from '../src/expression.mjs'
const near = (a, b, t = .006) => assert.ok(Math.abs(Math.abs(a) - Math.abs(b)) <= Math.max(t * Math.abs(b), 1e-6), `${a} ≠ ${b}`)
const dir = new URL('./lecture-notes/', import.meta.url)

test('Expressions: precedence, degrees, errors', () => {
  assert.equal(evaluate('2+3*4^2/2'), 26)
  assert.equal(evaluate('-2^2'), -4)
  near(evaluate('L*cos(a)', { L: 2, a: 60 }), 1)
  for (const x of ['2+', '2 3', 'none', 'constructor(1)', 'a.b', '1/0']) assert.throws(() => evaluate(x, {}), undefined, x)
})
if (existsSync(dir)) {
  const key = JSON.parse(readFileSync(new URL('answers.json', dir)))
  for (const f of readdirSync(dir).filter(f => /^S.*json$/.test(f))) test('Lecture note ' + f.slice(1, -5).replace('_', '.'), () => {
    const s = validate(JSON.parse(readFileSync(new URL(f, dir)))), r = solveScene(s)
    assert.ok(verify(s, r).ok); assert.deepEqual(r.undetermined, [])
    for (const [n, v] of Object.entries(key[f.slice(0, -5)])) near(r.answers.find(q => q.name === n).value, v)
  })
}
const beam = (loads, extra = {}) => ({ dim: 2, points: { A: [0, 0], B: [9, 0], C: [4, 0] }, bodies: { k: 'rigid' }, connections: [{ id: 'A', type: 'pin', at: 'A', a: 'k' }, { id: 'B', type: 'roller', at: 'B', a: 'k', normal: [0, 1] }], loads, diagrams: [{ body: 'k', from: 'A', to: 'B' }], ...extra })
test('Largest moment under a triangular load matches the formula', () => {
  const s = validate(beam([{ body: 'k', from: 'A', to: 'B', w0: 0, w1: 6, dir: [0, -1] }])), d = diagram(s, solveScene(s), s.diagrams[0])
  const m = d.pts.reduce((a, b) => b.M > a.M ? b : a)
  near(m.x, 27 ** .5, 1e-5); near(m.M, 9 * 27 ** .5 - 27 ** 1.5 / 9, 1e-6)
  near(d.at(9 - 1e-9).M, 0); near(d.at(0).V, 0)
  // Describing the load in reverse order must not change the result
  const t = beam([{ body: 'k', from: 'B', to: 'A', w0: 6, w1: 0, dir: [0, -1] }]), e = diagram(t, solveScene(t), t.diagrams[0])
  for (const x of [1, 4, 8]) near(d.at(x).M, e.at(x).M, 1e-9)
})
test('A moment load makes a jump in the diagram', () => {
  const s = beam([{ body: 'k', at: 'C', moment: 90 }]), d = diagram(s, solveScene(s), s.diagrams[0])
  near(d.at(4 + 1e-3).M - d.at(4 - 1e-3).M, -90, 1e-3); assert.ok(Math.abs(d.at(8.9999).M) < .01)
})
test('Unknown geometry matches the law of cosines', () => {
  const s = { dim: 2, points: { B: [0, 0], C: [6, 0], A: ['6-x', '-s'] }, bodies: { A: 'particle' }, solve: { params: { x: { guess: 2.5 }, s: { guess: 2 } }, conditions: ['AB.T = 4*g', 'AC.T = 6*g'] }, connections: [{ id: 'AB', type: 'cable', from: 'A', to: 'B', a: 'A' }, { id: 'AC', type: 'cable', from: 'A', to: 'C', a: 'A' }], loads: [{ body: 'A', at: 'A', force: [0, -80] }] }
  const r = solveScene(validate(s)); near(r.vals.x, 2.0977865625, 1e-6); near(r.vals.s, 3.9658836455, 1e-6)
})
test('Bad scenes are rejected with a clear message', () => {
  const s = beam([{ body: 'k', at: 'C', force: [0, -10] }])
  assert.throws(() => validate({ ...s, dim: 4 }), /dim/); assert.throws(() => validate({ ...s, up: 'q' }), /up/)
  assert.throws(() => validate({ ...s, connections: [{ id: 'A', type: 'pin', at: 'Z', a: 'k' }] }), /Z/)
  assert.throws(() => solveScene({ ...s, connections: [s.connections[0]] }), /equilibrium/)
  const two = { ...s, connections: [s.connections[0], { id: 'B', type: 'pin', at: 'B', a: 'k' }] }
  assert.deepEqual(solveScene(two).undetermined.sort(), ['A.fx', 'B.fx'])
  const upward = beam([{ body: 'k', at: 'C', force: [0, 10] }]); assert.match(solveScene(upward).warnings[0], /cannot pull/)
})
const d = new URL('../examples/', import.meta.url)
for (const f of readdirSync(d)) test('Example ' + f, () => {
  const s = validate(JSON.parse(readFileSync(new URL(f, d)))), r = solveScene(s)
  assert.ok(verify(s, r).ok); assert.deepEqual(r.undetermined, []); assert.deepEqual(r.warnings, [])
  const y = O.solutionPath(s, r); assert.ok(y.complete && y.steps.length <= 7)
  const b = O.determined(r, y.steps.map(a => a.t)); for (const k of y.wanted) near(b[k], r.scope[k], 1e-6)
  // Every free body on screen must be in equilibrium on its own
  for (const k of O.selectable(s)) for (const i of [0, 1]) { const t = O.terms(s, r, k, { k: 'F', i }), T = t.reduce((a, x) => a + x.coef * (x.known ? 1 : r.scope[x.key]), 0); assert.ok(Math.abs(T) < 1e-6 * Math.max(1, ...t.map(x => x.biggest * Math.abs(x.known ? 1 : r.scope[x.key]))), k) }
})
test('Method of sections: internal forces stay hidden', () => {
  const s = JSON.parse(readFileSync(new URL('4-truss.json', d))), r = solveScene(s), t = O.terms(s, r, 'left', { k: 'F', i: 1 }).map(x => x.key)
  assert.ok(t.includes('FC.T') && !t.includes('AF.T'))
})
