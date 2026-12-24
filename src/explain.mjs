// Labels, body names, equation terms and the solution path.
import { bodyOf, actionsOn, coefficient, bodyEquations, eliminate, sub, len } from './solver.mjs'

const AX = ['x', 'y', 'z']
export const formatNumber = (x, n = 2) => {
  const a = Math.abs(x)
  if (a < 1e-9) return '0'
  const d = a >= 100 ? Math.min(n, 1) : a < .1 ? 4 : a < 10 ? Math.max(n, 3) : n
  const t = x.toLocaleString('en-US', { maximumFractionDigits: d })
  return t === '-0' ? '0' : t.replace('-', '−')
}

export function symbolOf(u) {
  const c = u.con, L = c.label ?? c.id
  if (c.type === 'pin' || c.type === 'fixed' || c.type === 'bearing') return u.comp[0] === 'm' ? `M_${L}${u.comp[1] === 'z' && u.dim !== 3 ? '' : u.comp[1]}` : `${L}_${u.comp[1]}`
  if (c.label) return c.label
  if (/^[TFN](_|$)/.test(c.id)) return c.id
  return { cable: 'T_', link: 'F_', roller: 'N_', rope: 'T_', force: '', moment: '' }[c.type] + c.id
}
export const title = x => x.name ?? { pin: 'Pin ', roller: 'Roller ', fixed: 'Fixed support ', cable: 'Cable ', link: 'Member ', rope: 'Rope ', bearing: 'Bearing ', force: 'Force ', moment: 'Moment ' }[x.type]?.concat(x.id) ?? x.label ?? 'Load'
export const loadLabel = (l, i = 0) => l.label ?? l.id ?? (l.moment !== undefined ? 'M' : 'P') + (i || '')

/** Body, group or "*" (whole system) → body ids */
export const membersOf = (s, k) => k === '*' ? Object.keys(s.bodies) : s.groups?.[k]?.bodies ?? [k]
export const bodiesOf = (s, k) => k === '*' || s.groups?.[k] ? membersOf(s, k) : k
export const bodyName = (s, k) => k === '*' ? 'Whole system' : s.groups?.[k]?.label ?? bodyOf(s, k).label ?? (bodyOf(s, k).type === 'particle' ? 'Joint ' + k : k)
export function primaryBodies(s) {
  if (s.fbd?.length) return s.fbd
  const R = Object.keys(s.bodies).filter(b => bodyOf(s, b).type === 'rigid')
  return R.length ? R : Object.keys(s.bodies)
}
/** Everything that can be selected on screen: main bodies first, then groups, the whole system last. */
export function selectable(s) {
  const b = Object.keys(s.bodies)
  return [...new Set([...primaryBodies(s), ...Object.keys(s.groups ?? {}), ...b, ...(b.length > 1 ? ['*'] : [])])]
}

// --- Equations -----------------------------------------------------------

export const equationName = (s, eq, about) => eq.k === 'F' ? `ΣF_${AX[eq.i]}` : `ΣM_${about ?? 'O'}${s.dim === 3 ? ',' + AX[eq.i] : ''}`

/** Terms acting on a body: a coefficient for every unknown and load. */
export function terms(s, r, k, eq) {
  const m = new Map()
  let i = 0
  for (const e of actionsOn(r, bodiesOf(s, k))) {
    if (!m.has(e.key)) m.set(e.key, { key: e.key, known: !!e.known, title: e.known ? loadLabel(e.load, ++i) : symbolOf(e.u), coef: 0, biggest: 0, sources: [] })
    const t = m.get(e.key)
    t.coef += coefficient(e.t, eq); t.sources.push(e)
    t.biggest = Math.max(t.biggest, len(e.t.F ?? e.t.M))
  }
  const top = Math.max(1e-9, ...[...m.values()].filter(t => !t.known).map(t => Math.abs(t.coef)))
  const topK = Math.max(1e-9, ...[...m.values()].filter(t => t.known).map(t => t.biggest))
  for (const t of m.values()) { if (Math.abs(t.coef) < (t.known ? topK : Math.max(1, top)) * 1e-7) t.coef = 0; t.sign = Math.sign(t.coef) }
  return [...m.values()]
}

/** Finds which unknowns the verified equations pin down. */
export function determined(r, equations) {
  const keys = r.unknowns.map(u => u.key), out = {}
  if (!equations.length) return out
  const L = Math.max(1e-9, ...equations.flatMap(d => d.filter(t => !t.known).map(t => Math.abs(t.coef))))
  const rows = equations.map(d => keys.map(k => (d.find(t => t.key === k && !t.known)?.coef ?? 0) / L))
  const rhs = equations.map(d => -d.filter(t => t.known).reduce((a, t) => a + t.coef, 0) / L)
  const q = eliminate(rows, rhs, keys.length)
  keys.forEach((k, i) => { if (q.unique[i]) out[k] = q.x[i] })
  return out
}

export function goalsOf(s, r) {
  const keys = new Set(r.unknowns.map(u => u.key))
  const g = s.goal ?? r.answers.flatMap(q => q.refs).flatMap(k => k.endsWith('.mag') ? [...keys].filter(x => x.startsWith(k.slice(0, -3) + 'f')) : [k])
  return [...new Set(g)].filter(k => keys.has(k))
}

export function momentPoints(s, r, k) {
  const E = actionsOn(r, bodiesOf(s, k)), out = []
  for (const [n, p] of Object.entries(r.P)) if (/^\p{Lu}\d?$/u.test(n) && E.some(e => e.t.r && len(sub(e.t.r, p)) < 1e-9)) out.push([n, p])
  return out
}
/** Moment equilibrium does not apply to "particle" bodies whose forces are not concurrent (such as a painter). */
export function isValid(t, r) {
  let a = 0, m = 1e-9
  for (const x of t) { const q = x.coef * (x.known ? 1 : r.scope[x.key]); a += q; m = Math.max(m, Math.abs(q), x.biggest * 1e-3) }
  return Math.abs(a) < m * 1e-6
}
const isParticle = (s, k) => { const p = bodiesOf(s, k); return !Array.isArray(p) && bodyOf(s, p).type === 'particle' }

function candidates(s, r) {
  const out = [], ks = [...new Set([...primaryBodies(s), '*', ...Object.keys(s.groups ?? {}), ...Object.keys(s.bodies)])]
  for (const k of ks) {
    for (const eq of bodyEquations(s, bodiesOf(s, k), [0, 0, 0])) if (eq.k === 'F') out.push({ k, eq })
    if (!isParticle(s, k)) for (const [n, p] of momentPoints(s, r, k)) for (const eq of bodyEquations(s, bodiesOf(s, k), p)) if (eq.k === 'M') out.push({ k, eq, about: n })
  }
  for (const a of out) a.t = terms(s, r, a.k, a.eq)
  return out.filter(a => a.t.some(t => !t.known && t.coef) && isValid(a.t, r))
}

/** A short sequence of equations that leads to the goal. The solution path comes from here. */
export function solutionPath(s, r, start = []) {
  const A = candidates(s, r), wanted = goalsOf(s, r), chosen = []
  let D = start.slice(), found = determined(r, D)
  const fresh = a => a.t.filter(t => !t.known && t.coef && !(t.key in found))
  const finished = () => wanted.every(k => k in found)
  for (let i = 0; i < 40 && !finished(); i++) {
    let c = A.map(a => ({ a, y: fresh(a) })).filter(x => x.y.length)
    if (!c.length) break
    const unique = c.filter(x => x.y.length === 1)
    let batch = null
    if (unique.length) {
      const h = unique.find(x => wanted.includes(x.y[0].key))
      // The equation with the fewest terms is the easiest to solve by hand.
      batch = [(h ?? unique.sort((p, q) => p.a.t.filter(t => t.coef).length - q.a.t.filter(t => t.coef).length)[0]).a]
    } else {
      // The smallest set to be solved together
      c.sort((p, q) => p.y.length - q.y.length)
      c = c.slice(0, 40)
      out: for (let i1 = 0; i1 < c.length; i1++) for (let i2 = i1 + 1; i2 < c.length; i2++) {
        const b2 = determined(r, [...D, c[i1].a.t, c[i2].a.t])
        if (Object.keys(b2).length > Object.keys(found).length) { batch = [c[i1].a, c[i2].a]; break out }
      }
      if (!batch) batch = [c[0].a]
    }
    for (const a of batch) { D.push(a.t); const before = found; found = determined(r, D); chosen.push({ ...a, solvedKeys: Object.keys(found).filter(k => !(k in before)) }) }
  }
  // Drop steps that do not contribute to the goal
  for (let i = chosen.length - 1; i >= 0; i--) {
    const b = determined(r, [...start, ...chosen.filter((_, j) => j !== i).map(a => a.t)])
    if (wanted.every(k => k in b)) chosen.splice(i, 1)
  }
  let b = determined(r, start)
  chosen.forEach((a, i) => { const n = determined(r, [...start, ...chosen.slice(0, i + 1).map(x => x.t)]); a.solvedKeys = Object.keys(n).filter(k => !(k in b)); b = n })
  return { steps: chosen, complete: wanted.every(k => k in b), wanted }
}

/** Readable form of an equation. Known loads are written as numbers, unknowns as symbols. */
export function equationText(t, found = {}) {
  const p = []
  let K = 0
  for (const x of t) {
    if (!x.coef) continue
    if (x.known) { K += x.coef; continue }
    const a = Math.abs(x.coef), one = Math.abs(a - 1) < 1e-9
    p.push(`${x.coef < 0 ? '− ' : p.length ? '+ ' : ''}${one ? '' : formatNumber(a, 3) + '·'}${x.title}${x.key in found ? ` (${formatNumber(found[x.key])})` : ''}`)
  }
  if (Math.abs(K) > 1e-9) p.push(`${K < 0 ? '− ' : p.length ? '+ ' : ''}${formatNumber(Math.abs(K))}`)
  return p.join(' ') + ' = 0'
}
