// Three.js view. Draws the same scene in two panes: the system and the free body. Load arrows can be grabbed and pulled.
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { evaluate } from './expression.mjs'
import { G, bodyOf, cross, sub, len } from './solver.mjs'
import { groupSkeleton } from './skeleton.mjs'

const COLORS = { steel: 0x6d7f8d, navy: 0x2a3a49, light: 0xc3cdd4, orange: 0xf08a1d, teal: 0x159c8c, wood: 0xc08a52, red: 0xc8402f, blue: 0x3f78c9, green: 0x5c9458, concrete: 0xa9a59c, white: 0xf3f1ec, black: 0x23282d, yellow: 0xf0c33c }
export const ARROW = { load: 0xe2541b, reaction: 0x7a4fd0, tension: 0x1f6fe0, compression: 0xd1264f, neutral: 0x7b8790 }
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const UP = V(0, 1, 0), MIN_ARROW = .3, MAX_ARROW = 2.7

/** "T_AC 102 N" → T, subscript AC, then the value */
export function subscript(e, text) {
  for (const w of String(text).split(/(\s+|[()·])/)) {
    const m = /^([\p{L}Σ]{1,2}'*)_([\p{L}\p{N},]+)$/u.exec(w)
    if (m) { const b = document.createElement('sub'); b.textContent = m[2]; e.append(m[1], b) } else e.append(w)
  }
  return e
}

export function createView(host, handlers = {}) {
  let ren
  try { ren = new T.WebGLRenderer({ alpha: true, antialias: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 2)) } catch { return null }
  const overlay = document.createElement('div'); overlay.className = 'labels'
  host.prepend(ren.domElement, overlay)
  const cam = new T.OrthographicCamera(-5, 5, 4, -4, .01, 400), scene = new T.Scene(), world = new T.Group()
  const orbit = new OrbitControls(cam, ren.domElement)
  orbit.enablePan = false; orbit.minZoom = .5; orbit.maxZoom = 6
  scene.add(world, new T.HemisphereLight(0xffffff, 0xb9c2cc, 2.1))
  const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 7, 8); scene.add(sun)
  const geo = { cyl: new T.CylinderGeometry(1, 1, 1, 20), cone: new T.ConeGeometry(1, 1, 22), box: new T.BoxGeometry(), ball: new T.SphereGeometry(1, 22, 14) }
  const shared = new Set(Object.values(geo)), mats = new Map()
  const mat = (c, o = 1, flat = false) => {
    const k = c + '|' + o + flat
    if (!mats.has(k)) mats.set(k, new (flat ? T.MeshBasicMaterial : T.MeshStandardMaterial)({ color: c, side: T.DoubleSide, transparent: o < 1, opacity: o, depthWrite: o === 1, ...(flat ? { depthTest: false } : { roughness: .62, metalness: .08 }) }))
    return mats.get(k)
  }
  let S, R, ctr = V(), k = 1, axisOrder = [0, 1, 2], labels = [], handles = [], tips = [], fade = 1, floorY = 0, bodyExtent = 1, viewWidth = 6, viewHeight = 4, owner = null, order = 1, flash = false, sideRoom = 0

  const m3 = a => V(a[axisOrder[0]], a[axisOrder[1]], a[axisOrder[2]])
  const fromView = v => { const o = []; [v.x, v.y, v.z].forEach((x, i) => { o[axisOrder[i]] = x }); return o }
  const pos = a => m3(a).sub(ctr).multiplyScalar(k)
  const toScene = v => fromView(v.clone().multiplyScalar(1 / k).add(ctr))
  const num = x => evaluate(x, R.scope ?? { g: G, ...R.vals })
  const pt = p => typeof p === 'string' ? R.P[p] : [num(p[0] ?? 0), num(p[1] ?? 0), num(p[2] ?? 0)]
  const toColor = (c, d) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : COLORS[c] ?? COLORS[d]

  // --- Basic shapes
  function mesh(g, ge, c, p, flat) { const m = new T.Mesh(ge, mat(flash ? ARROW.load : c, fade, flat)); m.position.copy(p); m.userData.b = owner; if (flat) m.renderOrder = order++; g.add(m); return m }
  function addBox(g, p, x, y, z, c) { const m = mesh(g, geo.box, c, p); m.scale.set(x, y, z); return m }
  function addBall(g, p, r, c, flat) { const m = mesh(g, geo.ball, c, p, flat); m.scale.setScalar(r); return m }
  function addRod(g, a, b, r, c, ge = 'cyl', flat = false) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-9) return
    const m = mesh(g, geo[ge], c, a.clone().lerp(b, .5), flat)
    m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L)); return m
  }
  function addBar(g, a, b, w, c, t = .2) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-9) return
    const x = d.clone().normalize(), z = Math.abs(x.z) > .95 ? V(0, 1, 0) : V(0, 0, 1).addScaledVector(x, -x.z).normalize(), y = z.clone().cross(x)
    const m = addBox(g, a.clone().lerp(b, .5), L + w * .5, w, t, c); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); return m
  }
  function tag(p, text, cls = '', on = 0, dx = 0, dy = 0, tint, key, direction) {
    const e = document.createElement('div'); e.className = 'label ' + cls
    subscript(e, text)
    if (tint !== undefined) e.style.setProperty('--r', '#' + tint.toString(16).padStart(6, '0'))
    if (key) { e.dataset.key = key; e.onpointerenter = () => handlers.onHover?.(key); e.onpointerleave = () => handlers.onHover?.(null) }
    overlay.append(e); labels.push({ p, e, on, dx, dy, direction, pinned: cls.includes('ring') }); return e
  }
  /** A label whose value can be typed over. */
  function makeEditable(e, what, id) { if (!handlers.edit) return; e.classList.add('edit'); e.title = 'Change this value'; e.tabIndex = 0; e.setAttribute('role', 'button'); e.onclick = () => handlers.edit({ what, id }, e); e.onkeydown = q => { if (q.key === 'Enter' || q.key === ' ') { q.preventDefault(); e.onclick() } } }
  function drawShape(g, q, fallback) {
    const w = q.w !== undefined ? num(q.w) * k : undefined, r = q.r !== undefined ? num(q.r) * k : undefined, c = toColor(q.c, fallback)
    if (q.bar) for (let i = 1; i < q.bar.length; i++) addBar(g, pos(pt(q.bar[i - 1])), pos(pt(q.bar[i])), Math.max(w ?? .17, .05), c, Math.max(.12, Math.min(.36, w ?? .2)))
    if (q.cyl) for (let i = 1; i < q.cyl.length; i++) addRod(g, pos(pt(q.cyl[i - 1])), pos(pt(q.cyl[i])), r ?? .09, c)
    if (q.cone) addRod(g, pos(pt(q.cone[0])), pos(pt(q.cone[1])), r ?? .2, c, 'cone')
    if (q.tube) {
      const ps = q.tube.map(p => pos(pt(p)))
      if (ps.length === 2) addRod(g, ps[0], ps[1], r ?? .06, c)
      else mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps, false, 'centripetal'), 24 * ps.length, r ?? .06, 12), c, V())
      for (const p of [ps[0], ps.at(-1)]) addBall(g, p, r ?? .06, c)
    }
    if (q.ball) addBall(g, pos(pt(q.ball)), r ?? .15, c)
    if (q.box) { const z = q.size.map(x => num(x) * k), a = axisOrder.map(i => z[i]), m = addBox(g, pos(pt(q.box)), a[0], a[1], a[2] || .3, c); if (q.turn) m.rotation.z = num(q.turn) * Math.PI / 180 }
    if (q.disk) { const o = pos(pt(q.disk)), n = m3(q.axis ? pt(q.axis) : [0, 0, 1]).normalize().multiplyScalar(w ? w / 2 : .13); addRod(g, o.clone().sub(n), o.clone().add(n), r ?? .3, c); addRod(g, o.clone().addScaledVector(n, -1.1), o.clone().addScaledVector(n, 1.1), (r ?? .3) * .2, COLORS.navy) }
    if (q.plate) {
      const ps = q.plate.map(p => pos(pt(p))), t = w ?? .12, a = ps[1].clone().sub(ps[0]).normalize(), n = a.clone().cross(ps[2].clone().sub(ps[0])).normalize(), b = n.clone().cross(a)
      const sh = new T.Shape(ps.map(p => { const d = p.clone().sub(ps[0]); return new T.Vector2(d.dot(a), d.dot(b)) }))
      const m = mesh(g, new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }), c, ps[0].clone().addScaledVector(n, -t / 2)); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(a, b, n))
    }
  }
  const contactsOf = b => { const ps = []; for (const u of [...R.unknowns, ...R.knowns]) for (const t of u.parts) if (t.body === b && t.r && !ps.some(q => len(sub(t.r, q)) < 1e-9)) ps.push(t.r); return ps }
  function defaultShape(g, b) {
    const ps = contactsOf(b); if (ps.length < 2) return
    let A = ps[0], B = ps[1]
    for (const p of ps) for (const q of ps) if (len(sub(p, q)) > len(sub(A, B))) { A = p; B = q }
    if (ps.every(p => len(cross(sub(p, A), sub(B, A))) < 1e-6 * len(sub(B, A)) ** 2)) return addBar(g, pos(A), pos(B), .17, COLORS.steel)
    const c = ps.reduce((a, p) => a.add(pos(p)), V()).multiplyScalar(1 / ps.length)
    for (const p of ps) addBar(g, c, pos(p), .15, COLORS.steel)
  }
  function drawSupport(p, n, what) {
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(UP, n.clone().normalize()); world.add(g)
    if (what === 'fixed') { addBox(g, V(0, -.1), 1, .2, .75, COLORS.concrete); return }
    if (what === 'ring') { addBox(g, V(0, -.1), .5, .08, .4, COLORS.concrete); addRod(g, V(0, -.08), V(0, 0), .05, COLORS.navy); return }
    const h = what === 'roller' ? .3 : .36, s = new T.Shape(); s.moveTo(-.25, -h); s.lineTo(.25, -h); s.lineTo(.07, 0); s.lineTo(-.07, 0)
    mesh(g, new T.ExtrudeGeometry(s, { depth: .26, bevelEnabled: false }), COLORS.steel, V(0, 0, -.13))
    if (what === 'roller') for (const x of [-.15, .15]) addRod(g, V(x, -h - .07, -.14), V(x, -h - .07, .14), .07, COLORS.light)
    addBox(g, V(0, -h - (what === 'roller' ? .19 : .05)), .95, .09, .6, COLORS.concrete)
    addRod(g, V(0, 0, -.17), V(0, 0, .17), .075, COLORS.navy)
  }
  function drawSpring(g, a, b) {
    const L = b.distanceTo(a), ps = [V(0, 0, 0), V(L * .1, 0, 0)], n = 11
    for (let i = 0; i <= n * 14; i++) { const t = i / (n * 14), q = t * n * 2 * Math.PI; ps.push(V(L * (.12 + .76 * t), .13 * Math.sin(q), .13 * Math.cos(q))) }
    ps.push(V(L * .9, 0, 0), V(L, 0, 0))
    mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps), 300, .024, 6), COLORS.teal, a).quaternion.setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize())
  }
  function drawMember(c, rk) {
    const a = pos(pt(c.from)), b = pos(pt(c.to))
    if (c.spring) drawSpring(world, a, b)
    else if (c.look === 'piston') { const m = a.clone().lerp(b, .45); addRod(world, a, m, .045, rk ?? COLORS.light); addRod(world, m, b, .085, rk ?? COLORS.navy); addRod(world, m, m.clone().lerp(b, .06), .1, COLORS.steel) }
    else if (c.type === 'cable') addRod(world, a, b, .026, rk ?? COLORS.navy)
    else addBar(world, a, b, .13, rk ?? COLORS.steel, .14)
    if (!c.b || c.b === 'ground') {
      const d = a.clone().sub(b).normalize(), ax = ['x', 'y', 'z'].sort((p, q) => Math.abs(d[q]) - Math.abs(d[p])); let n = V(); n[ax[0]] = Math.sign(d[ax[0]])
      if (Math.abs(b.y - floorY) < 1e-6 && d.y > .05) n = V(0, 1, 0)
      if (c.side) n = m3(pt(c.side))
      drawSupport(b, n, c.type === 'cable' || c.spring ? 'ring' : 'pin')
    }
  }
  /** A rope or cable that carries a known load. If the point lies in the opening of a ring or hook, the rope loops around the material.
   *  Returns the distance from the point to the end of the rope, where the force arrow starts. */
  const ropeReach = new Map()
  function drawLoadCable(id, { body, length, anchored, side: wall }, p, n) {
    if (anchored) { // The other end is a point of the figure: the whole cable is drawn and the arrow lies on it
      const end = p.clone().addScaledVector(n, num(length) * k), ax = ['x', 'y', 'z'].reduce((a, b) => Math.abs(n[b]) > Math.abs(n[a]) + 1e-9 ? b : a), out = V(); out[ax] = -Math.sign(n[ax])
      addRod(world, p, end, .035, COLORS.wood); drawSupport(end, wall ? m3(pt(wall)) : out, 'ring'); return 0
    }
    world.updateMatrixWorld(true); ray.set(p.clone().applyMatrix4(world.matrixWorld), n)
    const hits = ray.intersectObjects(world.children, true).filter(x => x.object.userData.b === body).map(x => x.distance).filter((x, i, a) => !i || x - a[i - 1] > 1e-3)
    const loop = hits.length > 1 && hits.length % 2 === 0 && hits[0] > .05 && hits[1] - hits[0] < 1.2, start = loop ? hits[1] + .05 : 0
    // The end stays at the same distance while the force is turned, even where the hook is open
    const end = Math.max(ropeReach.get(id) ?? 0, start + .3, ropeReach.has(id) ? 0 : (loop ? hits[1] : 0) + ropeLength(length) * k); ropeReach.set(id, end)
    const at = d => p.clone().addScaledVector(n, d), side = Math.abs(n.z) < .9 ? V(0, 0, 1) : V(0, 1, 0)
    if (loop) { const o = mesh(world, new T.TorusGeometry((hits[1] - hits[0]) / 2 + .05, .045, 10, 32), COLORS.wood, at((hits[0] + hits[1]) / 2)); o.quaternion.setFromUnitVectors(V(0, 0, 1), n.clone().cross(side).normalize()) }
    addRod(world, at(start), at(end), .045, COLORS.wood); addRod(world, at(start + .08), at(Math.min(start + .34, end)), .075, COLORS.light)
    return end
  }
  const ropeLength = x => x === true ? .4 * bodyExtent : num(x)
  function drawConnection(c, rk) {
    if (c.type === 'link' || c.type === 'cable') return drawMember(c, rk)
    if (c.type === 'rope' && c.wraps) { // Straight parts between the pulleys, arcs around them
      for (const p of c.pulls) if ('toward' in p) addRod(world, pos(pt(p.at)), pos(pt(p.toward)), .026, rk ?? COLORS.navy)
      for (const w of c.wraps) { const o = pt(w.c), r = num(w.r), angle = p => Math.atan2(pt(p)[1] - o[1], pt(p)[0] - o[0]), a = angle(w.from), full = 2 * Math.PI, sweep = w.s * (((w.s * (angle(w.to) - a)) % full + full) % full), at = t => pos([o[0] + r * Math.cos(a + sweep * t), o[1] + r * Math.sin(a + sweep * t), 0]), n = Math.max(2, Math.ceil(Math.abs(sweep) * 8)); for (let i = 0; i < n; i++) addRod(world, at(i / n), at((i + 1) / n), .026, rk ?? COLORS.navy) }
      return
    }
    if (c.type === 'rope') { const seg = c.route ? c.route.map(p => pos(pt(p))) : null; if (seg) for (let i = 1; i < seg.length; i++) addRod(world, seg[i - 1], seg[i], .026, rk ?? COLORS.navy); else for (const p of c.pulls) if ('toward' in p) addRod(world, pos(pt(p.at)), pos(pt(p.toward)), .026, rk ?? COLORS.navy); return }
    if (c.type === 'force' || c.type === 'moment') return
    const p = pos(pt(c.at))
    if (c.b && c.b !== 'ground') { if (c.type === 'roller') return; if (S.dim === 2) addRod(world, p.clone().add(V(0, 0, -.2)), p.clone().add(V(0, 0, .2)), .085, COLORS.navy); else addBall(world, p, .12, COLORS.navy); return }
    if (c.type === 'bearing') { const t = mesh(world, new T.TorusGeometry(.2, .08, 12, 28), COLORS.navy, p); t.quaternion.setFromUnitVectors(V(0, 0, 1), m3(pt(c.axis)).normalize()); addBox(world, p.clone().add(V(0, -.34, 0)), .5, .2, .4, COLORS.concrete); return }
    drawSupport(p, c.type === 'roller' ? m3(pt(c.normal)) : c.side ? m3(pt(c.side)) : V(0, 1, 0), c.type)
  }

  // --- Arrows
  /** into=true: the tip touches the point (pushes); otherwise the arrow leaves the point (pulls). Returns the free end of the arrow. */
  function arrow(p, d, L, c, into, thick = 1) {
    const n = d.clone().normalize(), a = into ? p.clone().addScaledVector(n, -L) : p.clone(), h = Math.min(.28, L * .5), b = a.clone().addScaledVector(n, L), m = b.clone().addScaledVector(n, -h)
    addRod(world, a, m, .036 * thick, c, 'cyl', true); addRod(world, m, b, .11 * thick, c, 'cone', true)
    return into ? a : b
  }
  function curl(p, ax, sgn, c) {
    const n = ax.clone().normalize().multiplyScalar(sgn), q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n), r = .5, h = new T.Group(); h.position.copy(p); h.quaternion.copy(q); world.add(h)
    const at = t => V(r * Math.cos(t), r * Math.sin(t), 0), t1 = 3.6
    mesh(h, new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at(-.6 + (t1 + .6) * i / 23))), 48, .034, 8), c, V(), true)
    const e = at(t1); addRod(h, e, e.clone().add(V(-Math.sin(t1), Math.cos(t1), 0).multiplyScalar(.27)), .11, c, 'cone', true)
    return p.clone().add(at(1.9).applyQuaternion(q).multiplyScalar(1.35))
  }

  // --- Framing: the scale is set once on opening and stays fixed while dragging
  function shapePoints(bs) { const o = []; for (const b of bs) for (const q of bodyOf(S, b).shape ?? []) { for (const key of ['bar', 'tube', 'cyl', 'plate', 'cone']) for (const p of q[key] ?? []) o.push(pt(p)); for (const key of ['ball', 'disk']) if (q[key]) o.push(pt(q[key])); if (q.box) { const c = pt(q.box), z = q.size.map(num); o.push(c.map((x, i) => x - (z[i] ?? 0) / 2), c.map((x, i) => x + (z[i] ?? 0) / 2)) } } return o }
  function allPoints() { const o = shapePoints(Object.keys(S.bodies)); for (const b of Object.keys(S.bodies)) o.push(...contactsOf(b)); for (const c of S.connections) for (const p of [c.from, c.to, c.at]) if (p) o.push(pt(p)); if (S.draft) o.push(...Object.values(R.P))
    const z = boundsOf(o.length ? o : [[0, 0, 0]]).z; bodyExtent = Math.max(z.x, z.y, z.z, 1e-9)
    // Leave room for ropes that carry a load; they may start on the far side of a ring
    for (const l of S.loads ?? []) if (l.cable && l.force) { const f = l.force.map(num), L = Math.hypot(...f), p = pt(l.at), n = [0, 1, 2].map(i => (f[i] ?? 0) / (L || 1)), ahead = Math.max(0, ...shapePoints([l.body]).map(q => n.reduce((a, x, i) => a + x * ((q[i] ?? 0) - (p[i] ?? 0)), 0)))
      if (L > 1e-12) o.push(n.map((x, i) => (p[i] ?? 0) + x * (ropeLength(l.cable) + (l.anchored ? 0 : Math.min(ahead, .5 * bodyExtent) + .1 * bodyExtent)))) }
    return o }
  const boundsOf = ps => { const b = new T.Box3(); ps.forEach(p => b.expandByPoint(m3(p))); return { c: b.getCenter(V()), z: b.getSize(V()) } }
  function frame(s, r, iso, keepView) {
    S = s; R = r; ropeReach.clear(); axisOrder = s.dim === 3 ? { x: [2, 0, 1], y: [0, 1, 2], z: [1, 2, 0] }[s.up ?? 'z'] : [0, 1, 2]
    const A = boundsOf(allPoints()), extent = z => Math.max(z.x / 6.4, z.y / 3.9, z.z / 5, 1e-9)
    let horizontal = false; ctr = A.c; k = 1 / extent(A.z); let z = A.z.clone().multiplyScalar(k)
    // If a small part is selected, move closer; the direction stays the same
    if (iso) { const q = groupSkeleton(s, r, iso), ps = [...q.dots, ...q.lines.flat(), ...(q.dots.length ? [] : [...iso].flatMap(contactsOf))], B = boundsOf(ps); horizontal = s.dim === 2 && [...r.unknowns, ...r.knowns].some(u => u.parts.some(t => iso.has(t.body) && t.F && Math.abs(t.F[0] * (u.value ?? 1)) > 1e-6)); ctr = B.c; k = Math.min(1 / Math.max(extent(B.z), horizontal ? B.z.x / 4.8 : 0, 1e-9), k * 2.2); z = B.z.multiplyScalar(k).max(V(1, 1, 1)) }
    // Leave room for arrows and labels that stick out sideways in the free body
    if (handlers.freeBody) { viewWidth = Math.max(5.6, Math.max(z.x, z.z * .9) + (horizontal ? 7.6 : 3.9)); viewHeight = Math.max(4.8, z.y + 4.2); sideRoom = horizontal ? z.x + 4.4 : 0; return keepView && !headOn() ? resize() : recenter() }
    viewWidth = Math.max(5.6, Math.max(z.x, z.z * .9) + 3.3); viewHeight = Math.max(4.8, z.y + 4)
    keepView ? resize() : recenter()
  }

  /** Free body: no volume and no surroundings, only the line of the part and the points where forces act. */
  function drawLines(iso) {
    const m = getComputedStyle(host).color.match(/[\d.]+/g)?.slice(0, 3).map(Number), ink = m?.length === 3 ? m[0] << 16 | m[1] << 8 | m[2] : ARROW.neutral, stroke = (a, b, w = .032) => addRod(world, a, b, w, ink)
    const q = groupSkeleton(S, R, iso)
    for (const [x, y] of q.lines) stroke(pos(x), pos(y))
    for (const p of q.dots) addBall(world, pos(p), .06, ink)
  }
  /** Directions of the lines and arrows leaving a point */
  function directionsFrom(p, d) {
    const o = [], P = flat2(p)
    for (const [x, y] of groupSkeleton(S, R, d.iso).lines) { const L = len(sub(y, x)); if (len(cross(sub(P, x), sub(y, x))) < .01 * L * L) for (const q of [x, y]) if (len(sub(q, P)) > .02 * L && len(sub(P, x)) + len(sub(P, y)) < 1.01 * L) o.push(sub(q, P)) }
    for (const c of S.connections) if (['link', 'cable'].includes(c.type) && d.iso.has(c.a) && d.iso.has(c.b)) { const a = flat2(pt(c.from)), b = flat2(pt(c.to)); if (len(sub(a, P)) < 1e-9) o.push(sub(b, a)); if (len(sub(b, P)) < 1e-9) o.push(sub(a, b)) }
    for (const q of d.arrows ?? []) if (len(sub(flat2(q.p), P)) < 1e-9) o.push(q.into ? q.F.map(x => -x) : q.F)
    return o
  }
  /** A point name goes to the emptiest side among the lines and arrows. */
  function freeSide(p, d) {
    const A = directionsFrom(p, d).map(v => Math.atan2(v[1], v[0])), diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), empty = t => Math.min(Math.PI, ...A.map(a => diff(a, t)))
    const t = [225, 315, 135, 45, 270, 90, 180, 0, 202, 247, 292, 337, 157, 112, 67, 22].map(x => x * Math.PI / 180).reduce((x, y) => empty(y) > empty(x) + .06 ? y : x)
    return [18 * Math.cos(t), -18 * Math.sin(t)]
  }
  /** Where a dimension without "offset" goes: the nearest side of the figure that is empty, one row further out if a dimension is already there. */
  function freeOffset(a, b, placed) {
    const u = b.clone().sub(a).normalize(), mid = a.clone().lerp(b, .5), all = allPoints().map(pos), half = a.distanceTo(b) / 2
    // A wall or floor counts only where the dimension runs along it
    const blocks = S.dim === 2 ? (S.scenery ?? []).filter(q => q.box && !q.turn).map(q => ({ c: pos(pt(q.box)), z: q.size.map(x => num(x) * k / 2) })).filter(q => Math.abs(q.c.clone().sub(mid).dot(u)) < half + Math.abs(u.x) * q.z[0] + Math.abs(u.y) * q.z[1] - .1) : []
    const away = d => Math.max(...all.map(p => p.dot(d)), ...blocks.map(q => q.c.dot(d) + Math.abs(d.x) * q.z[0] + Math.abs(d.y) * q.z[1])) - mid.dot(d)
    const sides = S.dim === 2 ? [V(u.y, -u.x), V(-u.y, u.x)] : [V(0, -1, 0), V(0, 0, 1), V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0)].filter(d => Math.abs(d.dot(u)) < .3).map(d => d.addScaledVector(u, -d.dot(u)).normalize())
    if (S.dim === 2 && (sides[0].y > .01 || Math.abs(sides[0].y) <= .01 && sides[0].x < 0)) sides.reverse()
    const need = d => away(d) + (S.dim === 3 && d.y > .9 ? 1.2 : 0), d = sides.reduce((x, y) => need(y) < need(x) - .25 ? y : x); let L = Math.min(1.7, Math.max(0, away(d)) + .6)
    const clash = L => { const m = mid.clone().addScaledVector(d, L), h = a.distanceTo(b) / 2; return placed.some(q => { if (Math.abs(q.u.dot(u)) < .95) return false; const w = m.clone().sub(q.m), t = w.dot(u); return w.addScaledVector(u, -t).length() < .4 && Math.abs(t) < h + q.h - .05 }) }
    for (let i = 0; i < 4 && clash(L); i++) L += .5
    placed.push({ u, m: mid.clone().addScaledVector(d, L), h: a.distanceTo(b) / 2 }); return d.clone().multiplyScalar(L)
  }
  const flat2 = p => S.dim === 2 ? [p[0], p[1], 0] : p
  /** Directions in a 3D free body: x, y, z */
  function drawAxes() {
    const ns = 'http://www.w3.org/2000/svg', e = (t, a, x) => { const q = document.createElementNS(ns, t); for (const n in a) q.setAttribute(n, a[n]); if (x) q.textContent = x; return q }
    const g = e('svg', { class: 'axes', width: 84, height: 84, viewBox: '-42 -42 84 84', 'aria-hidden': 'true' })
    ;['x', 'y', 'z'].forEach((n, i) => { const v = m3([0, 1, 2].map(j => +(i === j))).transformDirection(cam.matrixWorldInverse), a = v.x * 26, b = -v.y * 26, l = Math.hypot(a, b) || 1; g.append(e('line', { x1: 0, y1: 0, x2: a, y2: b }), e('text', { x: a + a / l * 9, y: b + b / l * 9 + 4 }, n)) })
    host.querySelector('.axes')?.remove(); host.append(g)
  }

  /** d: { iso, selected, arrows, moments, spreadLoads, rings, cut } — iso: free-body pane */
  function draw(s, r, d) {
    S = s; R = r
    world.traverse(o => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose() }); world.clear(); overlay.replaceChildren(); labels = []; handles = []; tips = []; order = 1
    floorY = Math.min(...Object.values(r.P).map(p => pos(p).y))
    const peak = Math.max(1e-9, ...r.unknowns.map(u => Math.abs(u.value)))
    if (s.dim === 3) { const g = new T.GridHelper(16, 16, 0x8c98a2, 0x8c98a2); g.material.transparent = true; g.material.opacity = d.iso ? .1 : .2; g.position.y = floorY - .12; world.add(g) }
    const FADED = d.selected ? .38 : 1
    if (d.iso) drawLines(d.iso)
    else for (const b of Object.keys(s.bodies)) {
      fade = !d.selected || d.selected.has(b) ? 1 : FADED
      owner = b
      const sh = bodyOf(s, b).shape
      if (sh?.length) sh.forEach((q, i) => { flash = d.fresh?.k === 'b:' + b && i === sh.length - 1; drawShape(world, q, 'steel') })
      else if (bodyOf(s, b).type === 'rigid') { flash = d.fresh?.k === 'b:' + b; defaultShape(world, b) }
      else { const p = contactsOf(b)[0]; if (p) addRod(world, pos(p).add(V(0, 0, -.13)), pos(p).add(V(0, 0, .13)), .13, COLORS.navy) }
      flash = false
    }
    owner = null
    if (!d.iso) for (const c of s.connections) {
      const v = r.scope[c.id + '.T'], rk = v !== undefined && !c.spring && s.connections.length > 1 ? (Math.abs(v) < 1e-6 * peak ? ARROW.neutral : v > 0 ? ARROW.tension : ARROW.compression) : undefined
      fade = 1
      flash = d.fresh?.k === 'c:' + c.id; drawConnection(c, rk); flash = false
    }
    fade = 1
    if (!d.iso) for (const q of s.scenery ?? []) drawShape(world, q, 'concrete')

    // While building, points stay visible and parts land on them
    if (s.draft) for (const p of Object.values(r.P)) addBall(world, pos(p), .06, ARROW.neutral)
    const on = V(0, 0, s.dim === 2 ? .3 : 0)
    for (const o of d.arrows ?? []) {
      const L = Math.min(MAX_ARROW, MIN_ARROW + o.reach), f = m3(o.F), n = f.clone().normalize(), root = pos(d.iso ? flat2(o.p) : o.p), skip = o.cable ? drawLoadCable(o.key, o.cable, root, n) : 0
      const p = o.cable ? root.clone().addScaledVector(n, skip) : root.add(on), e = arrow(p, f, L, ARROW[o.kind], o.into)
      const out = o.into ? n.clone().negate() : n
      const h = o.into ? e : e.clone().addScaledVector(n, .2)
      if (!o.into) tips.push(e.clone().addScaledVector(n, -.08))
      // The name of an arrow that overlaps the line goes next to it
      const isFlat = Math.abs(n.x) >= Math.abs(n.y)
      const tagEl = o.aside ? tag(p.clone().addScaledVector(out, L * .85), o.title, 'force', 3, isFlat ? 0 : 44, isFlat ? -17 : 0, ARROW[o.kind], o.key) : tag(o.grab ? h.clone().addScaledVector(out, .15) : e, o.title, 'force', 3, 0, 0, ARROW[o.kind], o.key, out); if (o.grab) makeEditable(tagEl, 'load', o.key)
      if (o.grab) { addBall(world, h, .15, ARROW.load, true); addBall(world, h.clone().add(V(0, 0, .1)), .07, 0xffffff, true); handles.push({ what: 'tip', id: o.key, o: o.cable ? root : p, e: h, dir: n, into: o.into, skip }) }
      if (o.slide) { addBall(world, p, .1, ARROW.load, true); handles.push({ what: 'point', id: o.slide.title, e: p, seg: o.slide.seg.map(q => q.map(x => pos(x).add(on))) }) }
    }
    for (const q of d.spreadLoads ?? []) {
      const a = pos(q.p), b = pos(q.q), u = m3(q.u).normalize(), z = V(0, 0, s.dim === 2 ? .12 : 0), n = Math.max(5, Math.round(a.distanceTo(b) / .5)), into = []
      for (let i = 0; i <= n; i++) { const t = i / n, h = Math.min(MAX_ARROW, Math.max(-MAX_ARROW, (q.a + (q.b - q.a) * t) * q.scaleBy)), c = a.clone().lerp(b, t).add(z).addScaledVector(u, -.12); into.push(c.clone().addScaledVector(u, -h)); if (Math.abs(h) > .1) arrow(c, u.clone().multiplyScalar(Math.sign(h)), Math.abs(h), ARROW.load, true) }
      for (let i = 1; i < into.length; i++) addRod(world, into[i - 1], into[i], .02, ARROW.load, 'cyl', true)
      const last = Math.abs(q.b) >= Math.abs(q.a), e = last ? into.at(-1) : into[0], root = (last ? b : a).clone().add(z).addScaledVector(u, -.12)
      const tagEl = tag(e, q.title, 'force', 3, 0, -20, ARROW.load, q.key); if (q.grab) makeEditable(tagEl, 'load', q.key)
      if (q.grab) { addBall(world, e, .15, ARROW.load, true); addBall(world, e.clone().add(V(0, 0, .1)), .07, 0xffffff, true); handles.push({ what: 'spread', id: q.key, o: root, e, dir: u.clone().negate() }) }
    }
    for (const o of d.moments ?? []) { const tagEl = tag(curl(pos(o.p).add(on), m3(o.ax), o.sign, ARROW[o.kind]), o.title, 'force', 3, 0, 0, ARROW[o.kind], o.key); if (o.grab) makeEditable(tagEl, 'load', o.key) }
    for (const h of d.rings ?? []) tag(pos(h.p).add(on), '', 'ring', 9, 0, 0, ARROW[h.kind], h.key)

    // Point names, dimensions, angles
    const usedNames = new Set(); for (const c of s.connections) for (const p of [c.at, c.from, c.to]) if (typeof p === 'string') usedNames.add(p)
    for (const l of s.loads ?? []) if (typeof l.toward === 'string') usedNames.add(l.toward)
    for (const l of s.loads ?? []) if (typeof l.at === 'string') usedNames.add(l.at)
    const isoContacts = d.iso && [...d.iso].flatMap(contactsOf)
    for (const n of s.labels ?? [...usedNames].filter(n => /^\p{Lu}'?$/u.test(n))) if (r.P[n] && (!d.iso || isoContacts.some(p => len(sub(p, r.P[n])) < 1e-9))) tag(pos(r.P[n]).add(V(0, 0, .2)), n, 'point', 2, ...(d.iso && s.dim === 2 ? freeSide(r.P[n], d) : [-16, 18]))
    if (!d.iso) {
      const placed = []
      for (const [i, o] of (s.dims ?? []).entries()) {
        const A = pt(o.from), B = pt(o.to), of = o.offset, f = of ? m3([of[0], of[1], of[2] ?? 0]) : freeOffset(pos(A), pos(B), placed), a = pos(A).add(f), b = pos(B).add(f), u = b.clone().sub(a).normalize(), t = Math.abs(u.y) > .7 ? V(.12, 0, 0) : V(0, .12, 0)
        if (a.distanceTo(b) < .05) continue
        addRod(world, a, b, .011, ARROW.neutral); for (const p of [a, b]) addRod(world, p.clone().sub(t), p.clone().add(t), .011, ARROW.neutral)
        const tagEl = tag(a.clone().lerp(b, .5), o.text ?? len(sub(B, A)).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + (s.units?.length ?? 'm'), 'dim', 1); labels.at(-1).along = [a, b, f]; if (d.editable?.measure.has(i)) makeEditable(tagEl, 'dim', i)
      }
    }
    for (const [i, o] of (s.angles ?? []).entries()) {
      const at = pt(o.at); if (d.iso && !isoContacts.some(p => len(sub(p, at)) < 1e-9)) continue
      // In the free body only angles that describe an inclined force or the slope of the part itself remain
      if (d.iso) { const arm = x => typeof x === 'string' ? sub(r.P[x], at) : pt(x), Y = directionsFrom(at, d).filter(v => v.filter(x => Math.abs(x) > 1e-6 * len(v)).length > 1); if (![o.from, o.to].some(x => Y.some(v => len(cross(v, arm(x))) < 1e-6 * len(v) * len(arm(x))))) continue }
      const direction = x => typeof x === 'string' ? sub(r.P[x], at) : pt(x), a = m3(direction(o.from)).normalize(), b = m3(direction(o.to)).normalize(), t = a.angleTo(b); if (t < .02) continue
      const q = new T.Quaternion().setFromUnitVectors(a, b), kk = pos(at).add(V(0, 0, .16)), P = i => a.clone().applyQuaternion(new T.Quaternion().slerp(q, i)).multiplyScalar(.75).add(kk)
      for (let i = 0; i < 14; i++) addRod(world, P(i / 14), P((i + 1) / 14), .015, ARROW.neutral, 'cyl', true)
      addRod(world, kk, kk.clone().add(a), .01, ARROW.neutral, 'cyl', true)
      // In a narrow angle the number would cover the arrow; it moves to the free side of one arm
      let place = P(.5).sub(kk).multiplyScalar(1.5)
      if (d.iso && s.dim === 2 && t < .7) {
        const busy = directionsFrom(at, d).map(v => Math.atan2(v[1], v[0])), gap = x => Math.min(Math.PI, ...busy.map(y => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))))), A = Math.atan2(a.y, a.x), turn = Math.sign(a.x * b.y - a.y * b.x) * .42
        const x = [A - turn, A + turn / .42 * (t + .42)].reduce((x, y) => gap(y) > gap(x) + .05 ? y : x); if (gap(x) > .4) place = V(Math.cos(x), Math.sin(x), 0).multiplyScalar(1.05)
      }
      const tagEl = tag(place.add(kk), (t * 180 / Math.PI).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '°', 'dim', 1); if (d.editable?.ang.has(i)) makeEditable(tagEl, 'angle', i)
    }
    if (d.cut) { const m = mesh(world, geo.box, ARROW.tension, pos(d.cut.p), true); m.material = mat(ARROW.tension, .28, true); m.scale.set(.03, 1.5, 1); m.quaternion.setFromUnitVectors(V(1, 0, 0), m3(d.cut.u).normalize()) }
    render()
  }

  // --- Camera
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return
    const a = w / h, wide = sideRoom ? Math.max(5.6, sideRoom / (1 - Math.min(.45, 200 / w))) : viewWidth, t = Math.max(wide / a, viewHeight) / 2
    cam.top = t; cam.bottom = -t; cam.left = -t * a; cam.right = t * a; cam.updateProjectionMatrix(); ren.setSize(w, h); render()
  }
  let frontView = false
  function recenter(on = frontView) { if (!S) return; frontView = on; const flat = headOn(); orbit.enableRotate = !flat; cam.position.set(...(on || flat ? [0, 0, 40] : S.dim === 3 ? [13, 15, 34] : [7, 5.5, 38])); cam.zoom = 1; orbit.target.set(0, 0, 0); orbit.update(); resize() }
  /** When the other pane is rotated, this one follows. */
  const headOn = () => !!handlers.freeBody && S?.dim === 2
  function matchView(p) { if (headOn()) return; cam.position.copy(p); cam.lookAt(0, 0, 0); matching = true; orbit.update(); matching = false; render() }
  let matching = false
  orbit.addEventListener('change', () => { render(); if (!matching && !headOn()) handlers.onRotate?.(cam.position) })
  function render() {
    if (!S) return
    ren.render(scene, cam)
    S.dim === 3 ? drawAxes() : host.querySelector('.axes')?.remove()
    const w = host.clientWidth, h = host.clientHeight, put = [...handles.map(q => [toScreen(q.e), 8]), ...tips.map(q => [toScreen(q), 4])].map(([[X, Y], a]) => ({ X, Y, a, b: a })), slots = [[0, 0], [0, -22], [0, 22], [26, 0], [-26, 0], [28, -20], [-28, -20], [28, 20], [-28, 20], [0, -42], [0, 42], [52, 0], [-52, 0]]
    for (const l of [...labels].sort((a, b) => b.on - a.on)) {
      const q = l.p.clone().project(cam); let x = (1 + q.x) * w / 2 + l.dx, y = (1 - q.y) * h / 2 + l.dy
      if (l.pinned) { l.e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; continue }
      l.e.hidden = false
      const a = l.e.offsetWidth / 2 + 2, b = l.e.offsetHeight / 2 + 1
      // A dimension shorter than its number: the number moves outside, so the line stays visible
      if (l.along) { const [p, q] = l.along.slice(0, 2).map(toScreen), n = Math.hypot(q[0] - p[0], q[1] - p[1]); if (n < Math.abs(q[0] - p[0]) / (n || 1) * 2 * a + Math.abs(q[1] - p[1]) / (n || 1) * 2 * b + 14) { const o = l.along[2].clone().transformDirection(cam.matrixWorldInverse), h = Math.hypot(o.x, o.y); if (h > .1) { x += o.x / h * (a + 4); y -= o.y / h * (b + 6) } } }
      if (l.direction) { const y3 = l.direction.clone().transformDirection(cam.matrixWorldInverse), n = Math.hypot(y3.x, y3.y); if (n > .15) { x += Math.max(-1, Math.min(1, y3.x / n * 2)) * (a + 5); y -= y3.y / n * (b + 5) } else y -= b + 8 }
      // The name of an arrow gives way sideways or further out, not back over its own arrow
      let order = slots; if (l.direction) { const v = l.direction.clone().transformDirection(cam.matrixWorldInverse), n = Math.hypot(v.x, v.y) || 1, cost = ([ox, oy]) => { const h = Math.hypot(ox, oy); return h ? h - 34 * (ox * v.x - oy * v.y) / n / h : -99 }; order = [...slots].sort((p, q) => cost(p) - cost(q)) }
      l.e.hidden = !order.some(([ox, oy]) => {
        const X = Math.max(a + 4, Math.min(w - a - 4, x + ox)), Y = Math.max(b + 4, Math.min(h - b - 4, y + oy))
        if (put.some(r => Math.abs(r.X - X) < r.a + a && Math.abs(r.Y - Y) < r.b + b)) return false
        put.push({ X, Y, a, b }); l.e.style.transform = `translate(${X}px,${Y}px) translate(-50%,-50%)`; return true
      })
    }
  }
  /** The previous scene must not stay on screen while a new model is being built. */
  const wipe = () => { world.clear(); overlay.replaceChildren(); labels = []; handles = []; tips = []; ren.render(scene, cam) }
  const highlight = key => { for (const e of overlay.children) e.classList.toggle('lit', !!key && e.dataset.key === key) }

  // --- Grab and pull
  const ray = new T.Raycaster(), pointer = new T.Vector2()
  let grabbed = null, pressed = null
  const pointerAt = e => { const b = ren.domElement.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
  const toScreen = p => { const q = p.clone().project(cam); return [(1 + q.x) * host.clientWidth / 2, (1 - q.y) * host.clientHeight / 2] }
  const rayAt = ([x, y]) => { pointer.set(x / host.clientWidth * 2 - 1, 1 - y / host.clientHeight * 2); ray.setFromCamera(pointer, cam); return ray.ray }
  function nearestHandle(m, r = 24) { let best = null, d = r; for (const t of handles) { const [x, y] = toScreen(t.e), q = Math.hypot(x - m[0], y - m[1]) - (t.what === 'tip' ? 4 : 0); if (q < d) { d = q; best = t } } return best }
  /** Closest point to the ray: o + t·u */
  function alongLine(r, o, u) { const w = o.clone().sub(r.origin), b = u.dot(r.direction), d = u.dot(w), e = r.direction.dot(w), q = 1 - b * b; return q < 1e-6 ? 0 : (b * e - d) / q }
  function dragTo(m) {
    const r = rayAt(m), t = grabbed
    if (t.what === 'point') {
      let best = null
      for (const [a, b] of t.seg) { const u = b.clone().sub(a), L = u.length(); u.multiplyScalar(1 / L); const p = a.clone().addScaledVector(u, Math.min(L, Math.max(0, alongLine(r, a, u)))), q = r.distanceToPoint(p); if (!best || q < best.q) best = { p, q } }
      return handlers.pull?.('point', t.id, toScene(best.p.sub(V(0, 0, S.dim === 2 ? .3 : 0))))
    }
    if (t.what === 'spread') return handlers.pull?.('spread', t.id, alongLine(r, t.o, t.dir))
    let v
    if (S.dim === 2) { const q = r.intersectPlane(new T.Plane(V(0, 0, 1), -t.o.z), V()); if (!q) return; v = q.sub(t.o) } else { const d = t.into ? t.dir.clone().negate() : t.dir; v = d.clone().multiplyScalar(t.skip ? Math.max(.01, alongLine(r, t.o, d)) : alongLine(r, t.o, d)) }
    if (t.into) v.negate()
    const L = v.length() - (t.into ? 0 : .2) - t.skip; handlers.pull?.('tip', t.id, fromView(v.normalize()), Math.max(0, Math.min(MAX_ARROW, L) - MIN_ARROW))
  }
  let frameId = 0
  host.addEventListener('pointerdown', e => {
    if (e.target !== ren.domElement || e.button) return
    const m = pointerAt(e); pressed = m; grabbed = nearestHandle(m, e.pointerType === 'touch' ? 34 : 24)
    if (grabbed) { e.stopPropagation(); e.preventDefault(); host.setPointerCapture(e.pointerId); host.classList.add('dragging'); handlers.dragStart?.(grabbed.id) }
  }, true)
  host.addEventListener('pointermove', e => {
    const m = pointerAt(e)
    if (!grabbed) { if (e.pointerType !== 'touch') ren.domElement.style.cursor = nearestHandle(m) ? 'move' : ''; return }
    e.stopPropagation(); cancelAnimationFrame(frameId); frameId = requestAnimationFrame(() => grabbed && dragTo(m))
  }, true)
  const release = e => {
    if (grabbed) { cancelAnimationFrame(frameId); if (e.type === 'pointerup') dragTo(pointerAt(e)); grabbed = null; host.classList.remove('dragging'); e.stopPropagation(); handlers.dragEnd?.(); return }
    const m = pointerAt(e); if (e.type !== 'pointerup' || !pressed || Math.hypot(m[0] - pressed[0], m[1] - pressed[1]) > 5 || e.target !== ren.domElement) return
    rayAt(m); const h = ray.intersectObjects(world.children, true).find(x => x.object.userData.b); if (h) handlers.select?.(h.object.userData.b)
  }
  host.addEventListener('pointerup', release, true); host.addEventListener('pointercancel', release, true)
  new ResizeObserver(resize).observe(host)
  return { headOn: () => Math.abs(cam.position.x) + Math.abs(cam.position.y) < 1e-6, draw, frame, wipe, recenter, matchView, highlight, listHandles: () => handles.map(t => ({ what: t.what, id: t.id, xy: toScreen(t.e) })) }
}
