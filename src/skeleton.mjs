// Free-body line: derives from the drawing the simplest lines that join the points where forces act.
import { evaluate } from './expression.mjs'
import { bodyOf, add, sub, mul, dot, cross, len } from './solver.mjs'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
/** Projection of p onto [a,b] */
const closestOn = (p, [a, b]) => { const d = sub(b, a), L = dot(d, d); return L < 1e-18 ? a : add(a, mul(d, clamp(dot(sub(p, a), d) / L, 0, 1))) }
/** Closest points of two segments */
function closestPair(A, B) {
  const d1 = sub(A[1], A[0]), d2 = sub(B[1], B[0]), w = sub(A[0], B[0]), a = dot(d1, d1), e = dot(d2, d2), b = dot(d1, d2), c = dot(d1, w), f = dot(d2, w), n = a * e - b * b
  const candidate = [A[0], A[1]].map(p => [p, closestOn(p, B)]).concat([B[0], B[1]].map(p => [closestOn(p, A), p]))
  if (n > 1e-12 * a * e) { const s = clamp((b * f - c * e) / n, 0, 1), p = add(A[0], mul(d1, s)), q = closestOn(p, B); candidate.push([closestOn(q, A), q]) }
  return candidate.reduce((x, y) => len(sub(...y)) < len(sub(...x)) - 1e-12 ? y : x)
}

/** Returns { lines: [[p, q]], dots: [p] } in scene coordinates. A pulley is no circle, only the lines from its centre to the points where forces act (wheel: true). */
export function skeleton(s, r, b) {
  const num = x => evaluate(x, r.scope), flat = p => s.dim === 2 ? [p[0], p[1], 0] : p, pt = p => flat(typeof p === 'string' ? r.P[p] : [0, 1, 2].map(i => num(p[i] ?? 0)))
  const T = [], N = [], collect = (L, p) => { p = flat(p); if (!L.some(q => len(sub(p, q)) < 1e-9)) L.push(p) }
  for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) if (t.body === b && t.r) { if (u.spread) { collect(T, u.spread.p); collect(T, u.spread.q) } else { collect(T, t.r); collect(N, t.r) } }
  const C = bodyOf(s, b), sh = C.shape ?? [], out = { lines: [], dots: N }
  if (T.length < 2 && C.type === 'particle' || !T.length) return out
  if (C.line) return { ...out, lines: C.line.flatMap(l => l.slice(1).map((p, i) => [pt(l[i]), pt(p)])) }
  let extent = Math.max(0, ...T.flatMap(p => T.map(q => len(sub(p, q)))))
  const tol = Math.max(1e-9, .012 * extent)
  const el = sh.flatMap(q => ['bar', 'cyl', 'tube'].flatMap(k => q[k] ? q[k].slice(1).map((p, i) => [pt(q[k][i]), pt(p)]) : [])).filter(([p, q]) => len(sub(p, q)) > tol).map(u => ({ u, k: T.filter(p => len(sub(closestOn(p, u), p)) < tol).map(p => closestOn(p, u)), touch: T.filter(p => len(sub(closestOn(p, u), p)) < tol) }))
  const held = T.filter(p => el.some(e => e.touch.includes(p)))
  let segs = el
  if (held.length < 2 || !el.some(e => e.k.length > 1) && el.length < 2) {
    const d = sh.find(q => q.disk && T.some(p => { const L = len(sub(p, pt(q.disk))); return L < tol || Math.abs(L - num(q.r ?? 0)) < tol }))
    if (d) { const c = pt(d.disk); return { ...out, wheel: true, lines: T.filter(p => len(sub(p, c)) > tol).map(p => [c, p]) } }
    // Plate and box: draw the outline
    const boxShape = sh.filter(q => q.box).map(q => ({ c: pt(q.box), z: q.size.map(num), a: q.turn && s.dim === 2 ? num(q.turn) * Math.PI / 180 : 0 })).sort((x, y) => y.z[0] * y.z[1] - x.z[0] * x.z[1])[0], lev = sh.find(q => q.plate)
    let outline = []
    if (lev) { const p = lev.plate.map(pt); outline = p.map((q, i) => [q, p[(i + 1) % p.length]]) }
    else if (boxShape) {
      const { c, z, a } = boxShape, k = (x, y, t) => { const X = x * z[0] / 2, Y = y * z[1] / 2; return [c[0] + X * Math.cos(a) - Y * Math.sin(a), c[1] + X * Math.sin(a) + Y * Math.cos(a), s.dim === 2 ? 0 : c[2] + t * (z[2] ?? 0) / 2] }
      const face = t => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => k(x, y, t)), closeLoop = p => p.map((q, i) => [q, p[(i + 1) % 4]])
      outline = s.dim === 2 ? closeLoop(face(0)) : [...closeLoop(face(-1)), ...closeLoop(face(1)), ...face(-1).map((p, i) => [p, face(1)[i]])]
    }
    if (outline.length && T.length > 1 || outline.length && boxShape) {
      const inside = p => { const K = outline.flat(), within = i => Math.min(...K.map(q => q[i])) - tol <= p[i] && p[i] <= Math.max(...K.map(q => q[i])) + tol; return [0, 1, 2].every(within) }
      return { ...out, lines: [...outline, ...T.filter(p => !inside(p)).map(p => [p, outline.map(h => closestOn(p, h)).reduce((x, y) => len(sub(y, p)) < len(sub(x, p)) ? y : x)])] }
    }
    segs = []
  }
  // Points not covered by a line are elements of their own; everything is joined by the shortest path
  const elems = [...segs.map(e => ({ ...e, links: [] })), ...T.filter(p => !segs.some(e => e.touch.includes(p))).map(p => ({ u: [p, p], k: [p], touch: [p], links: [] }))]
  const parent = elems.map((_, i) => i), rootOf = i => parent[i] === i ? i : (parent[i] = rootOf(parent[i])), candidate = []
  for (let i = 0; i < elems.length; i++) for (let j = i + 1; j < elems.length; j++) { const [p, q] = closestPair(elems[i].u, elems[j].u); candidate.push({ i, j, p, q, L: len(sub(p, q)) }) }
  const links = []; for (const a of candidate.sort((x, y) => x.L - y.L)) if (rootOf(a.i) !== rootOf(a.j)) { parent[rootOf(a.i)] = rootOf(a.j); links.push(a) }
  // Ends without a force (decoration, hooks, hubs) are pruned
  let live = new Set(elems.keys()), B = links
  for (let stop = false; !stop;) { stop = true; for (const i of live) if (!elems[i].k.length && B.filter(a => a.i === i || a.j === i).length < 2) { live.delete(i); B = B.filter(a => a.i !== i && a.j !== i); stop = false } }
  for (const i of live) {
    const { u, k } = elems[i], K = [...k, ...B.flatMap(a => a.i === i ? [a.p] : a.j === i ? [a.q] : [])], d = sub(u[1], u[0]), t = K.map(p => dot(sub(p, u[0]), d)), p = K[t.indexOf(Math.min(...t))], q = K[t.indexOf(Math.max(...t))]
    if (len(sub(p, q)) > tol) out.lines.push([p, q])
  }
  for (const a of B) if (a.L > tol) out.lines.push([a.p, a.q])
  return out
}

/** Lines of several bodies isolated together. Members stay; pulleys and ropes inside the group appear only where they carry an outside force to a member. */
export function groupSkeleton(s, r, bodies) {
  const B = new Set(bodies); if (B.size < 2) return skeleton(s, r, [...B][0])
  const flat = p => s.dim === 2 ? [p[0], p[1], 0] : p, pt = p => flat(typeof p === 'string' ? r.P[p] : [0, 1, 2].map(i => evaluate(p[i] ?? 0, r.scope))), Q = [...B].map(b => skeleton(s, r, b))
  const base = Q.filter(q => !q.wheel).flatMap(q => q.lines), extra = Q.filter(q => q.wheel).flatMap(q => q.lines), dots = []
  for (const c of s.connections) {
    if (['link', 'cable'].includes(c.type) && B.has(c.a) && B.has(c.b)) base.push([pt(c.from), pt(c.to)])
    if (c.type === 'rope') { const pulls = c.pulls.filter(p => B.has(p.body)).map(p => ({ at: pt(p.at), to: 'toward' in p ? pt(p.toward) : null })); for (const p of pulls) if (p.to && pulls.some(q => q !== p && len(sub(q.at, p.to)) < 1e-9)) extra.push([p.at, p.to]) }
  }
  // Points where a force from outside the group acts
  for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) if (B.has(t.body) && t.r) {
    if (u.spread) { dots.push(...[u.spread.p, u.spread.q].map(flat)); continue }
    if (!u.parts.some(q => q !== t && B.has(q.body) && len(add(q.F ?? t.r, t.F ?? t.r)) < 1e-9 * Math.max(1, len(t.F ?? t.r)) && len(cross(sub(q.r, t.r), t.F ?? [0, 0, 0])) < 1e-9 * Math.max(1, len(q.r)) || q !== t && B.has(q.body) && !t.F && !q.F)) dots.push(flat(t.r))
  }
  const points = dots.filter((p, i) => dots.findIndex(q => len(sub(p, q)) < 1e-9) === i)
  if (!base.length) return { lines: extra, dots: points }
  const all = [...base, ...extra].flat(), tol = .004 * Math.max(...all.map(p => len(sub(p, all[0]))), 1e-9), same = (p, q) => len(sub(p, q)) < tol, onBase = p => base.some(l => len(sub(closestOn(p, l), p)) < tol), used = new Set()
  for (const p of points) if (!onBase(p)) { // Shortest way over ropes and pulleys to a member
    const queue = [{ p, way: [], L: 0 }], seen = []
    while (queue.length) {
      queue.sort((a, b) => a.L - b.L); const o = queue.shift(); if (seen.some(q => same(q, o.p))) continue; seen.push(o.p)
      if (onBase(o.p)) { o.way.forEach(i => used.add(i)); break }
      extra.forEach(([a, b], i) => { const n = same(a, o.p) ? b : same(b, o.p) ? a : null; if (n) queue.push({ p: n, way: [...o.way, i], L: o.L + len(sub(a, b)) }) })
    }
  }
  return { lines: [...base, ...[...used].map(i => extra[i])], dots: points }
}

/** Does an arrow leaving p in direction d overlap the line of the part? */
export const overlaps = (lines, p, d) => lines.some(([a, b]) => {
  const L = len(sub(b, a)), u = mul(sub(b, a), 1 / L); if (len(cross(u, d)) > .3 * len(d) || len(sub(closestOn(p, [a, b]), p)) > .01 * L) return false
  return [a, b].some(q => dot(sub(q, p), d) > .02 * L * len(d))
})

/** Do all forces pass through the same point? */
export function concurrent(r, b) { let first; for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) if (t.body === b && t.r) { if (!first) first = t.r; else if (len(sub(first, t.r)) > 1e-9) return false } return true }
