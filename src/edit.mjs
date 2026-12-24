// Typing a new value over a number on screen: reads the text, then changes the dimension through a slider or by shifting points.
import { evaluate, variables } from './expression.mjs'
import { G, add, sub, mul, dot, len } from './solver.mjs'

/** "1,471.5", "1.471,5", "12,5", "28*g", "300 N" → number */
export function parseNumber(text, unit = '') {
  let t = String(text).trim().replace(/−/g, '-')
  if (unit && t.toLowerCase().endsWith(unit.toLowerCase())) t = t.slice(0, -unit.length).trim()
  // 1,471.5 and 1,471 are thousands; 12,5 and 0,125 and 1.471,5 use a decimal comma
  if (/^-?[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, '')
  else if (/^-?\d[\d.]*,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '')
  else t = t.replace(/(\d),(?=\d)/g, '$1.')
  let x; try { x = evaluate(t, { g: G }) } catch { /* handled below */ }
  if (!t || !Number.isFinite(x)) throw Error('Type a number here.')
  return x
}
export const toInput = x => String(+x.toPrecision(7))

const point3 = (p, sc) => [0, 1, 2].map(i => evaluate(p[i] ?? 0, sc))
export const evalPoints = (s, vals) => Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, point3(p, { g: G, ...vals })]))
const coordinates = (s, vals) => Object.fromEntries(Object.entries(evalPoints(s, vals)).flatMap(([k, p]) => p.map((x, i) => [k + '.' + 'xyz'[i], x])))
const where = (s, vals) => { const P = evalPoints(s, vals), sc = { g: G, ...vals }; for (const k in P) 'xyz'.split('').forEach((a, i) => { sc[k + '.' + a] = P[k][i] }); return p => typeof p === 'string' ? P[p] : point3(p, sc) }

export const dimLength = (s, vals, d) => { const y = where(s, vals); return len(sub(y(d.to), y(d.from))) }
export function angleValue(s, vals, o) {
  const y = where(s, vals), at = y(o.at), direction = x => typeof x === 'string' ? sub(y(x), at) : y(x), a = direction(o.from), b = direction(o.to)
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180 / Math.PI
}
/** An angle measured to the direction of a force follows that force when the student turns it. */
export function followForces(s, vals, forces) {
  if (!s.angles?.length || !Object.keys(forces).length) return s.angles
  const y = where(s, vals), sc = { g: G, ...vals, ...coordinates(s, vals) }, dir = l => { const F = point3(l.force, sc), L = len(F); return L > 1e-12 ? mul(F, 1 / L) : null }
  const pulled = (s.loads ?? []).map((l, i) => ({ l, F: forces[l.id ?? 'load' + (i + 1)] })).filter(q => q.F && q.l.force && len(q.F) > 1e-12)
  const arm = (x, at) => { if (typeof x === 'string') return x; const d = point3(x, sc), q = pulled.find(({ l }) => { const u = dir(l); return u && len(sub(y(l.at), y(at))) < 1e-9 && dot(u, d) > (1 - 1e-9) * len(d) }); return q ? q.F : x }
  // Only the arm written with a parameter belongs to the force; the other one is the reference axis
  const owned = x => Array.isArray(x) && x.some(e => variables(e).length)
  return s.angles.map(a => ({ ...a, from: owned(a.from) ? arm(a.from, a.at) : a.from, to: owned(a.to) ? arm(a.to, a.at) : a.to }))
}
/** The parameter that drives this quantity. If there are several, only one with exactly the same value counts. null: none, false: it comes out of the solution. */
export function driverOf(s, vals, f) {
  const f0 = f(vals), moves = k => { const h = 1e-4 * Math.max(1, Math.abs(vals[k])); try { return Math.abs(f({ ...vals, [k]: vals[k] + h }) - f0) > 1e-9 } catch { return false } }
  if (Object.keys(s.solve?.params ?? {}).some(moves)) return false
  const A = Object.keys(s.params ?? {}).filter(moves), same = A.filter(k => Math.abs(vals[k] - f0) < 1e-6 * Math.max(1, f0))
  return same.length === 1 ? same[0] : A.length === 1 ? A[0] : null
}
/** Searches the parameter until the quantity reaches the wanted value. */
export function findParam(vals, k, f, target) {
  const g = x => f({ ...vals, [k]: x }) - target, tol = 1e-9 * Math.max(1, Math.abs(target))
  let a = vals[k], fa = g(a), b = a + (Math.abs(a) || 1) * 1e-3, fb = g(b)
  for (let i = 0; i < 60 && Math.abs(fb) > tol && fb !== fa; i++) { const c = b - fb * (b - a) / (fb - fa); a = b; fa = fb; b = c; fb = g(b) }
  if (!(Math.abs(fb) <= tol * 100)) throw Error('This dimension cannot reach that value.')
  return +b.toPrecision(12)
}
/** A dimension written as a constant: the side with fewer points beyond it is shifted; nothing in between changes. */
export function makeShift(s, vals, d, target) {
  const y = where(s, vals), A = y(d.from), B = y(d.to), L = len(sub(B, A)), u = mul(sub(B, A), 1 / L), P = Object.values(evalPoints(s, vals)), e = 1e-9 * Math.max(1, L)
  const ahead = P.filter(p => dot(sub(p, B), u) >= -e).length, fromView = P.filter(p => dot(sub(p, A), u) <= e).length
  return ahead <= fromView ? { u, threshold: dot(B, u), d: mul(u, target - L) } : { u: mul(u, -1), threshold: -dot(A, u), d: mul(u, L - target) }
}
const passes = (k, p) => dot(p, k.u) >= k.threshold - 1e-9 * Math.max(1, Math.abs(k.threshold))
export const shiftPoint = (k, p) => passes(k, p) ? add(p, k.d) : p

export function applyShifts(s, shiftList, vals) {
  for (const k of shiftList) {
    const y = where(s, vals), P = Object.values(evalPoints(s, vals)), isNumeric = p => Array.isArray(p) && !p.some(x => variables(x).some(q => q.includes('.')))
    const extra = p => { const n = k.d[2] ? 3 : p.length; return Array.from({ length: n }, (_, i) => k.d[i] ? `(${p[i] ?? 0})+(${k.d[i]})` : p[i] ?? 0) }
    const f = p => isNumeric(p) && passes(k, y(p)) ? extra(p) : p
    // A drawing point moves with the named point closest to it
    const nearestPoint = v => P.reduce((a, q) => len(sub(q, v)) < len(sub(a, v)) - 1e-12 ? q : a), moves = v => passes(k, nearestPoint(v)), g = p => isNumeric(p) && moves(y(p)) ? extra(p) : p
    const mapShape = q => {
      const o = { ...q }
      for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (q[a]) o[a] = q[a].map(g)
      for (const a of ['ball', 'disk']) if (q[a]) o[a] = g(q[a])
      if (q.box && isNumeric(q.box) && !q.turn) {
        const c = y(q.box), z = point3(q.size, { g: G, ...vals }), [a, b] = [-1, 1].map(t => { const v = c.map((x, i) => x + t * z[i] / 2); return moves(v) ? add(v, k.d) : v })
        o.box = c.map((_, i) => (a[i] + b[i]) / 2); o.size = q.size.map((x, i) => Math.abs(b[i] - a[i] - z[i]) < 1e-12 ? x : Math.max(z[i] * .05, b[i] - a[i]))
      } else if (q.box) o.box = g(q.box)
      return o
    }
    const mapFields = (q, ...title) => { const o = { ...q }; for (const a of title) if (Array.isArray(q[a])) o[a] = f(q[a]); return o }
    s = { ...s, points: Object.fromEntries(Object.entries(s.points).map(([n, p]) => [n, f(p)])),
      bodies: Object.fromEntries(Object.entries(s.bodies).map(([n, b]) => [n, b?.shape ? { ...b, shape: b.shape.map(mapShape) } : b])),
      connections: s.connections.map(c => { const o = mapFields(c, 'at', 'from', 'to'); if (c.route) o.route = c.route.map(f); if (c.pulls) o.pulls = c.pulls.map(p => mapFields(p, 'at', 'toward')); return o }),
      loads: (s.loads ?? []).map(l => mapFields(l, 'at', 'from', 'to')), scenery: s.scenery?.map(mapShape), dims: s.dims?.map(d => mapFields(d, 'from', 'to')), angles: s.angles?.map(a => mapFields(a, 'at')), diagrams: s.diagrams?.map(d => mapFields(d, 'from', 'to')) }
  }
  return s
}
