import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { solveScene, validate } from '../src/solver.mjs'
import { expandShorthand } from '../src/shorthand.mjs'
import { mergeScene } from '../src/memory.mjs'
import { draft } from '../src/draft.mjs'

const pipe = () => JSON.parse(readFileSync(new URL('./scenes/pipe.json', import.meta.url))), solve = (s, v) => solveScene(validate(expandShorthand(s)), v)
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`)

test('A force towards a point: the same as the unit vector worked out by hand', () => {
  const r = solve(pipe()), L = Math.hypot(.9, .6, .3), F = r.knowns.find(l => l.id === 'T_CE').parts[0].F
  ;[-.9, .6, -.3].forEach((x, i) => near(F[i], 840 * x / L))
  near(r.scope['O.fx'], 840 * .9 / L)
})
test('It follows when the point moves with a parameter', () => {
  const r = solve(pipe(), { T: 840, h: 1 }), L = Math.hypot(.9, 1, .3); near(r.knowns[0].parts[0].F[1], 840 / L)
})
test('Size with an angle or a direction', () => {
  const base = { dim: 2, points: { O: [0, 0], A: [3, 4] }, bodies: { O: 'particle' }, connections: [{ id: 'R', type: 'pin', at: 'O', a: 'O' }] }, force = l => solve({ ...base, loads: [{ id: 'P', body: 'O', at: 'O', ...l }] }).knowns[0].parts[0].F
  const a = force({ size: 10, angle: -30 }); near(a[0], 10 * Math.cos(Math.PI / 6)); near(a[1], -5)
  const b = force({ size: 10, dir: [3, 4] }); near(b[0], 6); near(b[1], 8)
  const c = force({ size: 10, dir: { from: 'A', to: 'O' } }); near(c[0], -6); near(c[1], -8)
  assert.throws(() => force({ size: 10 }), /toward/)
})
test('Moment of a force about a line, a point and an axis component', () => {
  const s = pipe(), r = a => { s.ask = [{ name: 'M', momentOf: 'T_CE', ...a }]; return solve(s).answers[0] }, L = Math.hypot(.9, .6, .3), T = 840 / L
  // r × F with r = (0.9, 0, 0.3), F = T (-0.9, 0.6, -0.3)
  const M = [0 * -.3 - .3 * .6, .3 * -.9 - .9 * -.3, .9 * .6].map(x => x * T)
  near(r({ about: ['O', 'A'] }).value, M[0]); near(r({ about: ['A', 'O'] }).value, -M[0]); near(r({ about: 'O' }).value, Math.hypot(...M)); near(r({ about: 'O', comp: 'z' }).value, M[2])
  assert.equal(r({ about: 'O' }).unit, 'N·m'); assert.throws(() => r({}), /about/); s.ask = [{ name: 'M', momentOf: 'nope', about: 'O' }]; assert.throws(() => solve(s), /nope/)
})
test('Dimensions by name', () => {
  assert.deepEqual(expandShorthand(pipe()).dims, [{ from: 'O', to: 'A' }, { from: 'A', to: 'B' }, { from: 'B', to: 'C' }, { from: ['E.x', 0, 'E.z'], to: 'E' }])
})
test('A plain "force" written over a short form replaces it', () => {
  const s = mergeScene(pipe(), { id: 'x', title: 'x', loads: [{ id: 'T_CE', force: [1, 2, 3] }] }); near(solve(s).knowns.find(l => l.id === 'T_CE').parts[0].F[1], 2)
})
test('While building, a load waits until the point it pulls towards has arrived', () => {
  const s = pipe(), { E, ...points } = s.points; assert.ok(!draft({ ...s, points }).items.some(o => o.k === 'l:T_CE')); assert.ok(draft(s).items.some(o => o.k === 'l:T_CE'))
})

const frame = () => JSON.parse(readFileSync(new URL('./scenes/pulley-frame.json', import.meta.url)))
test('Rope over two pulleys: tangent points and pins agree with a moment balance worked out by hand', () => {
  for (const vals of [{}, { r: .1 }, { h: .9, r: .15 }]) {
    const s = frame(), v = { m: 40, h: .5, r: .12, ...vals }, r = solve(s, v), W = v.m * 9.81
    near(r.scope['T.T'], W)
    // Whole system about D; then member DEC about C, where the rope pulls straight up at E
    near(r.scope['A.fx'], -W * (1.2 + v.r) / v.h); near(r.scope['D.fy'], -W * (1.2 - .7 + v.r) / 1.2); near(r.scope['A.fy'] + r.scope['D.fy'], W)
    const q = expandShorthand(s), touch = q.connections.find(c => c.id === 'T').wraps
    assert.equal(touch.length, 2); assert.equal(q.pulleys, undefined); assert.ok(expandShorthand(q).connections.length === q.connections.length)
    const rope = r.unknowns.find(u => u.key === 'T.T').parts, P = { B: r.P.B, C: r.P.C }
    for (const t of rope) if (P[t.body]) { const d = [t.r[0] - P[t.body][0], t.r[1] - P[t.body][1]]; near(Math.hypot(...d), v.r); assert.ok(Math.abs(d[0] * t.F[0] + d[1] * t.F[1]) < 1e-9) }
  }
})
test('Rope crossing between pulleys that turn in opposite directions, and under a moving pulley', () => {
  const s = { dim: 2, points: { M: [0, 0], N: [4, 0], Z: [8, 1] }, bodies: { k: 'particle' }, pulleys: { M: { r: 1 }, N: { r: .5 } }, connections: [{ id: 'T', type: 'rope', path: [{ weight: 100 }, { over: 'M', turn: 'cw' }, { over: 'N', turn: 'ccw' }, { at: 'Z' }] }, { id: 'K', type: 'pin', at: 'Z', a: 'k' }] }, r = solve(s), t = r.unknowns.find(u => u.key === 'T.T').parts.find(q => q.body === 'M' && q.F[0] > .1)
  near(Math.abs(t.F[1]), 1.5 / 4); near(r.scope['T.T'], 100)
  const m = solve({ dim: 2, points: { H: [0, 0], F: [1, 3], A: [0, 3] }, bodies: { hook: 'particle' }, pulleys: { H: { r: .5, on: 'hook' }, F: { r: .5 } }, connections: [{ id: 'T', type: 'rope', path: [{ at: [-.5, 3] }, { over: 'H', turn: 'ccw' }, { over: 'F', turn: 'cw' }, { weight: 60 }] }], loads: [{ body: 'hook', at: 'H', force: [0, -120] }] })
  near(m.scope['T.T'], 60)
})
test('Clear messages for a rope that cannot be followed', () => {
  const s = frame(); s.connections[2].path[1].turn = 'left'; assert.throws(() => solve(s), /cw/); s.connections[2].path[1].over = 'Q'; assert.throws(() => solve(s), /pulleys/)
})
