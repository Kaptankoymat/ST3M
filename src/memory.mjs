// Model memory: start a similar problem from an old model and write only the differences.
// fresh (3 problems) → used in that time: warm (10 problems) → used 2 more times in that time: permanent
// An expired model is not deleted, it moves to the archive; a model used from the archive becomes warm again.
import READY from './parts.mjs'
import { bodyOf } from './solver.mjs'

export const LIFETIME = { fresh: 3, warm: 10 }, PERMANENT_USES = 2, ARCHIVE_SIZE = 200
export const emptyLibrary = () => ({ counter: 0, lastId: null, active: [], archive: [] })
const isObject = x => x && typeof x === 'object' && !Array.isArray(x)

const without = (x, keys) => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k)))
/** null deletes; connections and loads match by "id", ask by "name". */
function merge(x, y, paths) {
  if (paths === 'params') {
    const o = { ...x }
    for (const [k, v] of Object.entries(y)) {
      if (v === null) { delete o[k]; continue }
      const p = isObject(o[k]) ? { ...o[k], ...(isObject(v) ? v : { value: v }) } : v
      if (isObject(p) && p.min !== undefined) { p.min = Math.min(p.min, p.value); p.max = Math.max(p.max, p.value) }
      o[k] = p
    }
    return o
  }
  if (isObject(x) && isObject(y)) { const o = { ...x }; for (const [k, v] of Object.entries(y)) if (v === null) delete o[k]; else o[k] = merge(x[k], v, paths ? paths + '.' + k : k); return o }
  const an = { connections: 'id', loads: 'id', ask: 'name' }[paths]
  if (an && Array.isArray(x) && Array.isArray(y)) {
    const o = x.map(e => structuredClone(e))
    for (const e of y) { const i = o.findIndex(q => q[an] === e[an]); if (e.remove) { if (i >= 0) o.splice(i, 1) } else if (i >= 0) o[i] = 'size' in o[i] && 'force' in e && !('size' in e) ? { ...without(o[i], ['size', 'toward', 'angle', 'dir']), ...e } : 'type' in e && e.type !== o[i].type || 'force' in e && !('force' in o[i]) || 'w0' in e && !('w0' in o[i]) ? e : { ...o[i], ...e }; else o.push(e) }
    return o
  }
  return structuredClone(y)
}

/** Applies differences to an old model. */
export function mergeScene(a, b) {
  // Text belongs to the old problem and is not inherited
  const { question, given, assumptions, image, base, ...rest } = a, { base: _, ...diff } = b
  return merge(rest, diff, '')
}

/** Joins the pieces written live, in order, into one scene. */
export function joinPieces(pieces) {
  let s = {}
  for (const { order, done, ...b } of [...pieces].sort((a, b) => a.order - b.order)) s = merge(s, b, '')
  return s
}

/** {"part":"motor","at":"G","scale":0.8,"flip":true} → drawing items */
export function expandParts(s) {
  if (!JSON.stringify(s).includes('"part"')) return s
  const openScene = library => library.flatMap(q => {
    if (!q?.part) return [q]
    const P = (Object.hasOwn(s.parts ?? {}, q.part) && s.parts[q.part]) || (Object.hasOwn(READY, q.part) && READY[q.part])
    if (!Array.isArray(P)) throw Error(`"${q.part}" is not a known part.`)
    const at = typeof q.at === 'string' ? ['x', 'y', 'z'].map(e => `${q.at}.${e}`) : [0, 1, 2].map(i => q.at?.[i] ?? 0), k = q.scale ?? 1
    // In 3D z is up: the part's y axis maps to z, its x axis to x
    const up = s.dim === 3 ? s.up ?? 'z' : 'y', extra = v => ({ x: [v[1], v[2] ?? 0, v[0]], y: [v[0], v[1], v[2] ?? 0], z: [v[0], v[2] ?? 0, v[1]] })[up]
    const pointExpr = v => { if (!Array.isArray(v)) throw Error(`"${q.part}" must use plain numeric coordinates.`); return extra([q.flip ? `-(${v[0]})` : v[0], v[1], v[2]]).map((x, i) => `(${at[i]})+(${x})*(${k})`) }
    return P.map(e => {
      const o = { ...e }
      for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (e[a]) o[a] = e[a].map(pointExpr)
      for (const a of ['ball', 'disk', 'box']) if (e[a]) o[a] = pointExpr(e[a])
      for (const a of ['r', 'w']) if (e[a] !== undefined) o[a] = `(${e[a]})*(${k})`
      if (e.size) o.size = extra(e.size).map(x => `(${x})*(${k})`)
      if (e.axis) o.axis = extra(e.axis)
      return o
    })
  })
  const q = { ...s, bodies: Object.fromEntries(Object.entries(s.bodies ?? {}).map(([k, b]) => [k, isObject(b) && b.shape ? { ...b, shape: openScene(b.shape) } : b])) }
  if (s.scenery) q.scenery = openScene(s.scenery)
  return q
}

export function usedParts(s) {
  const o = new Set(), walk = x => { if (Array.isArray(x)) x.forEach(walk); else if (isObject(x)) { if (typeof x.part === 'string') o.add(x.part); Object.values(x).forEach(walk) } }
  walk(s.bodies); walk(s.scenery); return [...o]
}

/** One line that describes the model in the library. */
export function summary(s) {
  const T = { pin: 'pin', roller: 'roller/contact', fixed: 'fixed', bearing: 'bearing', link: 'member', cable: 'cable', rope: 'rope', force: 'unknown force', moment: 'unknown moment' }, n = {}
  for (const c of s.connections) { const t = c.spring ? 'spring' : T[c.type]; n[t] = (n[t] ?? 0) + 1 }
  const b = Object.keys(s.bodies), names = b.map(k => bodyOf(s, k).label ?? k)
  const spread = (s.loads ?? []).filter(l => 'w0' in l).length, point = (s.loads ?? []).length - spread
  return `${s.dim}D, ${b.length > 4 ? b.length + ' bodies' : names.join(' + ')}; ${Object.entries(n).map(([t, k]) => k > 1 ? `${k} × ${t}` : t).join(', ')}; ${[point && `${point} load${point > 1 ? 's' : ''}`, spread && `${spread} distributed load${spread > 1 ? 's' : ''}`].filter(Boolean).join(', ')}`.slice(0, 160)
}

/**
 * Advances the library when a problem is processed.
 * event: { id, used: [entry id], fresh: [{ id, title, kind, summary }] } */
export function advance(library, event) {
  const L = { ...emptyLibrary(), ...structuredClone(library ?? {}) }
  // Sending the same scene again with a correction does not count as a new problem
  if (L.lastId === event.id) { for (const y of event.fresh) { const e = L.active.find(q => q.id === y.id); if (e) Object.assign(e, { title: y.title, summary: y.summary }); else if (!L.archive.some(q => q.id === y.id)) L.active.push({ ...y, stage: 'fresh', expires: L.counter + LIFETIME.fresh }) } return L }
  L.counter++; L.lastId = event.id
  const n = L.counter, dropped = L.active.filter(e => e.stage !== 'permanent' && n > e.expires)
  L.active = L.active.filter(e => !dropped.includes(e)); L.archive.push(...dropped.map(({ id, title, kind, summary }) => ({ id, title, kind, summary })))
  for (const id of new Set([...event.used, ...event.fresh.filter(y => [...L.active, ...L.archive].some(e => e.id === y.id)).map(y => y.id)])) {
    let e = L.active.find(q => q.id === id)
    if (!e) { const i = L.archive.findIndex(q => q.id === id); if (i < 0) continue; e = { ...L.archive.splice(i, 1)[0], stage: 'fresh' }; L.active.push(e) }
    if (e.stage === 'fresh') Object.assign(e, { stage: 'warm', expires: n + LIFETIME.warm, uses: 0 })
    else if (e.stage === 'warm' && ++e.uses >= PERMANENT_USES) { e.stage = 'permanent'; delete e.expires; delete e.uses }
  }
  for (const y of event.fresh) if (![...L.active, ...L.archive].some(e => e.id === y.id)) L.active.push({ ...y, stage: 'fresh', expires: n + LIFETIME.fresh })
  const order = { permanent: 0, warm: 1, fresh: 2 }; L.active.sort((a, b) => order[a.stage] - order[b.stage])
  L.archive = L.archive.slice(-ARCHIVE_SIZE)
  return L
}
