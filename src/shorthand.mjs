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
  if (s.pulleys || list(s.connections).some(c => c?.path)) ropes(o)
  if (o.loads) o.loads = list(o.loads).map(l => {
    if (l?.size === undefined) return l?.dir ? { ...l, dir: direction(l.dir) } : l
    if (l.angle !== undefined) return { ...l, force: [`(${l.size})*cos(${l.angle})`, `(${l.size})*sin(${l.angle})`] }
    const d = l.toward !== undefined ? between(l.at, l.toward) : direction(l.dir); if (!Array.isArray(d)) return l
    return { ...l, force: d.map(x => `(${l.size})*(${x})/${length(d)}`), ...(l.toward !== undefined && l.cable === true ? { cable: length(d), anchored: true } : {}) }
  })
  if (o.connections) o.connections = list(o.connections).map(c => { const q = { ...c }; for (const k of ['dir', 'normal', 'axis']) if (c?.[k]) q[k] = direction(c[k]); return q })
  if (s.dims) o.dims = list(s.dims).map(d => {
    if (typeof d !== 'string') return d
    const [from, to] = d.split('-').map(x => x.trim()); if (to) return { from, to }
    const [p, a] = from.split('.'), i = AXES.indexOf(a); if (i < 0) return d
    return { from: coordinates(p).map((x, k) => k === i ? 0 : x).slice(0, n), to: p }
  })
  return o
}

/** "pulleys" become bodies with their pins; the "path" of a rope becomes pulls at the tangent points. Changes o. */
function ropes(o) {
  const P = o.pulleys ?? {}, bodies = { ...o.bodies }, connections = [], pins = [], loads = [...list(o.loads)], nameOf = b => bodies[b]?.label ?? b
  for (const [k, p] of Object.entries(P)) {
    const at = p.at ?? k, on = [p.on ?? 'ground'].flat(), pin = { type: 'pin', at }
    bodies[k] = { type: 'rigid', label: p.label ?? 'Pulley ' + k, shape: [{ disk: at, r: p.r, w: `(${p.r})*0.25`, c: p.c ?? 'light' }] }
    if (on.length > 1) { // The pin joins several parts and the pulley: it is a small body of its own
      const id = 'pin_' + k; bodies[id] = { type: 'particle', label: 'Pin ' + k }
      on.forEach((b, i) => pins.push({ ...pin, id: `${k}_${b}`, a: b, b: id, label: k + "'".repeat(i), name: `Pin ${k} on ${nameOf(b)}` }))
      pins.push({ ...pin, id: k, a: k, b: id, label: 'P' + k, name: `Pin ${k} on the pulley` })
    } else pins.push(on[0] === 'ground' ? { ...pin, id: k, a: k, name: `Pin of pulley ${k}`, ...(p.side ? { side: p.side } : {}) } : { ...pin, id: k, a: on[0], b: k, name: `Pin ${k} (pulley)` })
  }
  for (const c of list(o.connections)) {
    if (!c?.path) { connections.push(c); continue }
    if (o.dim === 3) throw Error(`${c.id}: "path" works only in 2D; write "pulls" instead.`)
    const { path, ...rope } = c, node = path.map(q => {
      if (q.over !== undefined) { const p = P[q.over]; if (!p) throw Error(`${c.id}: "${q.over}" is not in "pulleys".`); if (!['cw', 'ccw'].includes(q.turn)) throw Error(`${c.id}: the rope turns "cw" or "ccw" around pulley ${q.over}.`); return { body: q.over, c: coordinates(p.at ?? q.over), centre: p.at ?? q.over, r: p.r, s: q.turn === 'cw' ? -1 : 1 } }
      return q.weight !== undefined ? { weight: q } : { body: q.body ?? 'ground', name: q.at, c: coordinates(q.at) }
    })
    node.forEach((n, i) => {
      if (!n.weight) return
      const first = i === 0, m = node[first ? 1 : i - 1], q = n.weight, key = q.id ?? 'load_' + c.id, r = m?.r ?? .1, name = q.name ?? 'Suspended object'; if (!m?.c) throw Error(`${c.id}: a weight hangs from a pulley or a point.`)
      n.body = key; n.c = [m.r === undefined ? m.c[0] : `(${m.c[0]})${(first ? m.s : -m.s) > 0 ? '+' : '-'}(${m.r})`, `(${m.c[1]})-(${q.drop ?? `3*(${r})`})`]
      bodies[key] = { type: 'particle', label: name, shape: [{ box: [n.c[0], `(${n.c[1]})-(${r})*0.6`], size: [1, 1, 1].map(() => `(${r})*1.2`), c: 'orange' }] }
      loads.push({ id: q.load ?? 'W', name: `Weight of the ${name.toLowerCase()}`, label: q.load ?? 'W', body: key, at: n.c, force: [0, `-(${q.weight})`], hang: true })
    })
    const pulls = [], wraps = []
    node.slice(1).forEach((b, i) => {
      const a = node[i], dx = `((${b.c[0]})-(${a.c[0]}))`, dy = `((${b.c[1]})-(${a.c[1]}))`, reach = n => n.r === undefined ? '0' : `${n.s < 0 ? '-' : ''}(${n.r})`
      // Direction of the line that touches both circles; a point is a circle of radius zero
      const t = `(atan2(${dy},${dx})-asin((${reach(b)}-(${reach(a)}))/sqrt(${dx}^2+${dy}^2)))`, touch = n => n.r === undefined ? n.name ?? n.c.slice(0, 2) : [`(${n.c[0]})+(${reach(n)})*sin(${t})`, `(${n.c[1]})-(${reach(n)})*cos(${t})`]
      const p = touch(a), q = touch(b); pulls.push({ body: a.body, at: p, toward: q }, { body: b.body, at: q, toward: p }); a.out = p; b.in = q
    })
    for (const n of node) if (n.r !== undefined && n.in && n.out) wraps.push({ c: n.centre, r: n.r, s: n.s, from: n.in, to: n.out })
    connections.push({ ...rope, pulls, wraps })
  }
  connections.push(...pins)
  Object.assign(o, { bodies, connections, loads }); delete o.pulleys
}
