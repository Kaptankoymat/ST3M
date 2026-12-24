// Partial scene: picks what can already be drawn from the pieces that arrive while Claude is writing. Computes no forces.
import { evaluate } from './expression.mjs'
import { validate, assemble, scopeOf, defaults, bodyOf, len } from './solver.mjs'
import { expandParts } from './memory.mjs'
import { expandShorthand } from './shorthand.mjs'
import { title, bodyName, loadLabel } from './explain.mjs'

const list = x => Array.isArray(x) ? x : []
const attempt = f => { try { return f() } catch { return undefined } }

/**
 * Returns { s, r, items }, or null if there is nothing to draw yet.
 * items, in build order: { k: key, title?: name shown in the list, kind } */
export function draft(raw) {
  raw = attempt(() => expandShorthand(raw)) ?? raw
  const dim = raw.dim === 3 ? 3 : 2, up = ['x', 'y', 'z'].includes(raw.up) ? raw.up : undefined
  const vals = attempt(() => defaults(raw)) ?? {}
  for (const [k, p] of Object.entries(raw.solve?.params ?? {})) vals[k] = attempt(() => evaluate(p.guess ?? p, vals)) ?? 1
  const empty = { dim, up, units: raw.units, points: {}, bodies: {}, connections: [], loads: [] }
  const assembleAll = q => { const r = assemble(q, vals), checkNumber = x => { if (!x.every(Number.isFinite)) throw Error('not a number') }; Object.values(r.P).forEach(checkNumber); for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) for (const v of [t.r, t.F, t.M]) if (v) checkNumber(v); return r }
  for (const [k, p] of Object.entries(raw.points ?? {})) if (Array.isArray(p) && attempt(() => assembleAll({ ...empty, points: { [k]: p } }))) empty.points[k] = p
  if (!Object.keys(empty.points).length) return null
  const P = assembleAll(empty).P, sc = scopeOf(empty, { sc: { g: 9.81, ...vals }, P, unknowns: [] })
  const checkNumber = x => { if (!Number.isFinite(evaluate(x, sc))) throw Error('not a number') }
  const checkPoint = p => { if (typeof p === 'string') { if (!Object.hasOwn(P, p)) throw Error('no such point') } else p.forEach(checkNumber) }
  const checkShape = q => { for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (q[a]) { if (q[a].length < (a === 'plate' ? 3 : 2)) throw Error('missing'); q[a].forEach(checkPoint) } for (const a of ['ball', 'disk', 'box', 'axis']) if (q[a]) checkPoint(q[a]); for (const a of ['r', 'w', 'turn']) if (q[a] !== undefined) checkNumber(q[a]); if (q.box) q.size.forEach(checkNumber); return true }
  // Every item is tried on its own: if one is incomplete, only that one waits
  const unpack = q => (attempt(() => expandParts({ dim, up, parts: raw.parts, scenery: [q] }).scenery) ?? []).filter(e => attempt(() => checkShape(e)))
  const s = { ...empty, draft: true, scenery: list(raw.scenery).flatMap(unpack) }, items = Object.keys(P).length ? [{ k: 'n' }] : []
  if (s.scenery.length) items.push({ k: 'z' })
  for (const [k, b] of Object.entries(raw.bodies ?? {})) {
    const c = attempt(() => bodyOf(raw, k)); if (!['rigid', 'particle'].includes(c?.type)) continue
    const sh = list(c.shape).flatMap(unpack)
    s.bodies[k] = { ...c, shape: sh }
    items.push({ k: 'b:' + k, kind: 'part', title: c.type === 'particle' ? null : bodyName(raw, k), body: k, n: 1 }, ...sh.slice(1).map((_, i) => ({ k: 'b:' + k, body: k, n: i + 2 })))
  }
  for (const c of list(raw.connections)) if (attempt(() => validate({ ...s, connections: [c], loads: [] }) && assembleAll({ ...s, connections: [c], loads: [] }))) { s.connections.push(c); items.push({ k: 'c:' + c.id, kind: ['link', 'cable', 'rope'].includes(c.type) ? 'tension' : 'reaction', title: title(c) }) }
  list(raw.loads).forEach((l, i) => { const id = l?.id ?? 'load' + (i + 1), q = { ...l, id }; if (attempt(() => Object.hasOwn(s.bodies, l.body) && assembleAll({ ...s, connections: [], loads: [q] }))) { s.loads.push(q); items.push({ k: 'l:' + id, kind: 'load', title: l.name ?? loadLabel(q) }) } })
  s.dims = list(raw.dims).filter(d => attempt(() => { checkPoint(d.from); checkPoint(d.to); list(d.offset).forEach(checkNumber); return true }))
  s.angles = list(raw.angles).filter(d => attempt(() => { checkPoint(d.at); checkPoint(d.from); checkPoint(d.to); return true }))
  if (s.dims.length + s.angles.length) items.push({ k: 'o' })
  s.labels = list(raw.labels).length ? raw.labels.filter(n => Object.hasOwn(P, n)) : Object.keys(P).filter(n => /^\p{Lu}'?$/u.test(n))
  const r = assembleAll(s); r.unknowns.forEach(u => { u.value = 0 }); r.vals = vals; r.scope = sc; r.answers = []; r.warnings = []
  return { s, r, items }
}

/** Only the items placed so far. */
export function upTo({ s, r }, items) {
  const K = new Set(items.map(o => o.k)), n = {}
  for (const o of items) if (o.body) n[o.body] = o.n
  const q = { ...s, scenery: K.has('z') ? s.scenery : [], dims: K.has('o') ? s.dims : [], angles: K.has('o') ? s.angles : [],
    bodies: Object.fromEntries(Object.entries(s.bodies).filter(([k]) => k in n).map(([k, b]) => [k, { ...b, shape: b.shape.slice(0, n[k]) }])),
    connections: s.connections.filter(c => K.has('c:' + c.id)), loads: s.loads.filter(l => K.has('l:' + l.id)) }
  return { s: q, r: { ...r, unknowns: r.unknowns.filter(u => K.has('c:' + u.con.id)), knowns: r.knowns.filter(l => K.has('l:' + l.id)) } }
}

/** Largest force, used for the length of load arrows in a draft. */
export const largestForce = r => Math.max(1e-9, ...r.knowns.filter(l => !l.spread).map(l => l.parts[0].F ? len(l.parts[0].F) : 0))
