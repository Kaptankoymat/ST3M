// Short forms that save writing: a force towards a point, a direction between two points, a dimension by name.
// The scene keeps the short form; the long form is worked out before the scene is checked and drawn.
const AXES = ['x', 'y', 'z']
const list = x => Array.isArray(x) ? x : []
const coordinates = p => typeof p === 'string' ? AXES.map(a => `${p}.${a}`) : [0, 1, 2].map(i => p?.[i] ?? 0)

export function expandShorthand(s) {
  if (!s || typeof s !== 'object') return s
  const n = s.dim === 3 ? 3 : 2, between = (p, q) => { const a = coordinates(p), b = coordinates(q); return b.slice(0, n).map((x, i) => `(${x})-(${a[i]})`) }
  const length = d => `sqrt(${d.map(x => `(${x})^2`).join('+')})`
  const direction = d => d && !Array.isArray(d) && typeof d === 'object' && d.to !== undefined ? between(d.from, d.to) : d
  const o = { ...s }
  if (s.loads) o.loads = list(s.loads).map(l => {
    if (l?.size === undefined) return l?.dir ? { ...l, dir: direction(l.dir) } : l
    if (l.angle !== undefined) return { ...l, force: [`(${l.size})*cos(${l.angle})`, `(${l.size})*sin(${l.angle})`] }
    const d = l.toward !== undefined ? between(l.at, l.toward) : direction(l.dir); if (!Array.isArray(d)) return l
    return { ...l, force: d.map(x => `(${l.size})*(${x})/${length(d)}`), ...(l.toward !== undefined && l.cable === true ? { cable: length(d), anchored: true } : {}) }
  })
  if (s.connections) o.connections = list(s.connections).map(c => { const q = { ...c }; for (const k of ['dir', 'normal', 'axis']) if (c?.[k]) q[k] = direction(c[k]); return q })
  if (s.dims) o.dims = list(s.dims).map(d => {
    if (typeof d !== 'string') return d
    const [from, to] = d.split('-').map(x => x.trim()); if (to) return { from, to }
    const [p, a] = from.split('.'), i = AXES.indexOf(a); if (i < 0) return d
    return { from: coordinates(p).map((x, k) => k === i ? 0 : x).slice(0, n), to: p }
  })
  return o
}
