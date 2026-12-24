// Three.js sahnesi: cisimler, mesnetler, kuvvet okları, ölçüler ve "kayma" canlandırması.
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { hesapla } from './ifade.mjs'
import { G, cismi, cross, sub, len } from './motor.mjs'

const RENK = { steel: 0x6d7f8d, navy: 0x2a3a49, light: 0xc3cdd4, orange: 0xf08a1d, teal: 0x159c8c, wood: 0xc08a52, red: 0xc8402f, blue: 0x3f78c9, green: 0x5c9458, concrete: 0xa9a59c, white: 0xf3f1ec, black: 0x23282d, yellow: 0xf0c33c }
export const OK = { yuk: 0xe2541b, tepki: 0x7a4fd0, cekme: 0x1f6fe0, basi: 0xd1264f, notr: 0x7b8790 }
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const UP = V(0, 1, 0)

/** "T_AC 102 N" → T, alt simge AC, sonra değer */
export function altYazi(e, text) {
  for (const w of String(text).split(/(\s+|[()·])/)) {
    const m = /^([\p{L}Σ]{1,2})_([\p{L}\p{N},]+)$/u.exec(w)
    if (m) { const b = document.createElement('sub'); b.textContent = m[2]; e.append(m[1], b) } else e.append(w)
  }
  return e
}

export function gorunumKur(host, overlay) {
  const cam = new T.OrthographicCamera(-5, 5, 4, -4, .01, 400), scene = new T.Scene(), world = new T.Group()
  let ren
  try { ren = new T.WebGLRenderer({ alpha: true, antialias: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 2)) } catch { ren = null }
  if (!ren) return null
  host.prepend(ren.domElement)
  const orbit = new OrbitControls(cam, ren.domElement)
  orbit.enablePan = false; orbit.minZoom = .5; orbit.maxZoom = 6
  scene.add(world, new T.HemisphereLight(0xffffff, 0xb9c2cc, 2.1))
  const sun = new T.DirectionalLight(0xffffff, 2.2); sun.position.set(-4, 7, 8); scene.add(sun)
  const geo = { cyl: new T.CylinderGeometry(1, 1, 1, 20), cone: new T.ConeGeometry(1, 1, 22), box: new T.BoxGeometry(), ball: new T.SphereGeometry(1, 22, 14) }
  const shared = new Set(Object.values(geo)), mats = new Map()
  const mat = (c, o = 1, flat = false) => {
    const k = c + '|' + o + flat
    if (!mats.has(k)) mats.set(k, new (flat ? T.MeshBasicMaterial : T.MeshStandardMaterial)({ color: c, side: T.DoubleSide, transparent: o < 1, opacity: o, depthWrite: o === 1, ...(flat ? {} : { roughness: .62, metalness: .08 }) }))
    return mats.get(k)
  }
  let S, R, ctr = V(), k = 1, zup = false, labels = [], gruplar = {}, yaricap = 4, sonKam = '', solgun = 1, anim = 0

  const m3 = a => zup ? V(a[1], a[2], a[0]) : V(a[0], a[1], a[2])
  const pos = a => m3(a).sub(ctr).multiplyScalar(k)
  const num = x => hesapla(x, R.scope ?? { g: G, ...R.vals })
  const pt = p => typeof p === 'string' ? R.P[p] : [num(p[0] ?? 0), num(p[1] ?? 0), num(p[2] ?? 0)]
  const renk = (c, d) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : RENK[c] ?? RENK[d]

  function mesh(g, ge, c, p, flat) { const m = new T.Mesh(ge, mat(c, solgun, flat)); m.position.copy(p); g.add(m); return m }
  function kutu(g, p, x, y, z, c) { const m = mesh(g, geo.box, c, p); m.scale.set(x, y, z); return m }
  function top_(g, p, r, c) { const m = mesh(g, geo.ball, c, p); m.scale.setScalar(r); return m }
  function mil(g, a, b, r, c, ge = 'cyl', flat = false) {
    const d = b.clone().sub(a), L = d.length()
    if (L < 1e-9) return
    const m = mesh(g, geo[ge], c, a.clone().lerp(b, .5), flat)
    m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L)); return m
  }
  function lama(g, a, b, w, c, t = .2) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-9) return
    const x = d.clone().normalize(), z = Math.abs(x.z) > .95 ? V(0, 1, 0) : V(0, 0, 1).addScaledVector(x, -x.z).normalize(), y = z.clone().cross(x)
    const m = kutu(g, a.clone().lerp(b, .5), L + w * .5, w, t, c); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); return m
  }
  function tag(p, text, cls = '', on = 0, dx = 0, dy = 0, renk_) {
    const e = document.createElement('div'); e.className = 'et ' + cls
    altYazi(e, text)
    if (renk_ !== undefined) e.style.setProperty('--r', '#' + renk_.toString(16).padStart(6, '0'))
    overlay.append(e); labels.push({ p, e, on, dx, dy })
  }

  function sekil(g, q, ana) {
    const w = q.w !== undefined ? num(q.w) * k : undefined, r = q.r !== undefined ? num(q.r) * k : undefined
    if (q.bar) for (let i = 1; i < q.bar.length; i++) lama(g, pos(pt(q.bar[i - 1])), pos(pt(q.bar[i])), Math.max(w ?? .17, .05), renk(q.c, ana), Math.max(.12, Math.min(.36, w ?? .2)))
    if (q.cyl) for (let i = 1; i < q.cyl.length; i++) mil(g, pos(pt(q.cyl[i - 1])), pos(pt(q.cyl[i])), r ?? .09, renk(q.c, ana))
    if (q.cone) mil(g, pos(pt(q.cone[0])), pos(pt(q.cone[1])), r ?? .2, renk(q.c, ana), 'cone')
    if (q.tube) {
      const ps = q.tube.map(p => pos(pt(p)))
      if (ps.length === 2) mil(g, ps[0], ps[1], r ?? .06, renk(q.c, ana))
      else mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps, false, 'centripetal'), 24 * ps.length, r ?? .06, 12), renk(q.c, ana), V())
      for (const p of [ps[0], ps.at(-1)]) top_(g, p, r ?? .06, renk(q.c, ana))
    }
    if (q.ball) top_(g, pos(pt(q.ball)), r ?? .15, renk(q.c, ana))
    if (q.box) { const z = q.size.map(x => num(x) * k), a = zup ? [z[1], z[2], z[0]] : z; const m = kutu(g, pos(pt(q.box)), a[0], a[1], a[2] || .3, renk(q.c, ana)); if (q.turn) m.rotation.z = num(q.turn) * Math.PI / 180 }
    if (q.disk) { const c = pos(pt(q.disk)), n = m3(q.axis ? pt(q.axis) : [0, 0, 1]).normalize().multiplyScalar(w ? w / 2 : .13); mil(g, c.clone().sub(n), c.clone().add(n), r ?? .3, renk(q.c, ana)); mil(g, c.clone().addScaledVector(n, -1.1), c.clone().addScaledVector(n, 1.1), (r ?? .3) * .2, RENK.navy) }
    if (q.plate) {
      const ps = q.plate.map(p => pos(pt(p))), t = w ?? .12, a = ps[1].clone().sub(ps[0]).normalize(), n = a.clone().cross(ps[2].clone().sub(ps[0])).normalize(), b = n.clone().cross(a)
      const sh = new T.Shape(ps.map(p => { const d = p.clone().sub(ps[0]); return new T.Vector2(d.dot(a), d.dot(b)) }))
      const m = mesh(g, new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }), renk(q.c, ana), ps[0].clone().addScaledVector(n, -t / 2)); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(a, b, n))
    }
  }
  function varsayilanSekil(g, b) {
    const ps = [], put = p => { if (p && !ps.some(q => len(sub(p, q)) < 1e-9)) ps.push(p) }
    for (const u of [...R.unknowns, ...R.knowns]) for (const t of u.parts) if (t.body === b) put(t.r)
    if (ps.length < 2) return
    let A = ps[0], B = ps[1]
    for (const p of ps) for (const q of ps) if (len(sub(p, q)) > len(sub(A, B))) { A = p; B = q }
    const line = ps.every(p => len(cross(sub(p, A), sub(B, A))) < 1e-6 * len(sub(B, A)) ** 2)
    if (line) return lama(g, pos(A), pos(B), .17, RENK.steel)
    const c = ps.reduce((a, p) => a.add(pos(p)), V()).multiplyScalar(1 / ps.length)
    for (const p of ps) lama(g, c, pos(p), .15, RENK.steel)
  }

  function zemin(p, n, tip) {
    // n: zeminden cisme bakan yön
    const g = new T.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(UP, n.clone().normalize()); world.add(g)
    if (tip === 'fixed') { kutu(g, V(0, -.1), 1, .2, .75, RENK.concrete); return }
    if (tip === 'halka') { kutu(g, V(0, -.1), .5, .08, .4, RENK.concrete); mil(g, V(0, -.08), V(0, 0), .05, RENK.navy); return }
    const h = tip === 'roller' ? .3 : .36, s = new T.Shape(); s.moveTo(-.25, -h); s.lineTo(.25, -h); s.lineTo(.07, 0); s.lineTo(-.07, 0)
    mesh(g, new T.ExtrudeGeometry(s, { depth: .26, bevelEnabled: false }), RENK.steel, V(0, 0, -.13))
    if (tip === 'roller') for (const x of [-.15, .15]) mil(g, V(x, -h - .07, -.14), V(x, -h - .07, .14), .07, RENK.light)
    kutu(g, V(0, -h - (tip === 'roller' ? .19 : .05)), .95, .09, .6, RENK.concrete)
    mil(g, V(0, 0, -.17), V(0, 0, .17), .075, RENK.navy)
  }
  function yay(g, a, b) {
    const L = b.distanceTo(a), ps = [V(0, 0, 0), V(L * .1, 0, 0)], n = 11
    for (let i = 0; i <= n * 18; i++) { const t = i / (n * 18), q = t * n * 2 * Math.PI; ps.push(V(L * (.12 + .76 * t), .13 * Math.sin(q), .13 * Math.cos(q))) }
    ps.push(V(L * .9, 0, 0), V(L, 0, 0))
    const m = mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps), 420, .024, 7), RENK.teal, a); m.quaternion.setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize())
  }
  function eleman(c, renk_) {
    const a = pos(pt(c.from)), b = pos(pt(c.to)), g = new T.Group(); world.add(g)
    if (c.spring) yay(g, a, b)
    else if (c.look === 'piston') { const m = a.clone().lerp(b, .45); mil(g, a, m, .045, renk_ ?? RENK.light); mil(g, m, b, .085, renk_ ?? RENK.navy); mil(g, m, m.clone().lerp(b, .06), .1, RENK.steel) }
    else if (c.type === 'cable') mil(g, a, b, .026, renk_ ?? RENK.navy)
    else lama(g, a, b, .13, renk_ ?? RENK.steel, .14)
    if (!c.b || c.b === 'ground') { const d = a.clone().sub(b).normalize(), ax = ['x', 'y', 'z'].sort((p, q) => Math.abs(d[q]) - Math.abs(d[p])); let n = V(); n[ax[0]] = Math.sign(d[ax[0]]); if (enAlt(b) && d.y > .05) n = V(0, 1, 0); if (c.side) n = m3(pt(c.side)); if (c.type === 'cable' || c.spring) zemin(b, n, 'halka'); else zemin(b, n, 'pin') }
    return g
  }
  let altY = 0
  const enAlt = p => Math.abs(p.y - altY) < 1e-6

  /** Ok: uc=true ise ucu noktaya değer (iter), değilse noktadan çıkar (çeker). */
  function ok(g, p, d, L, c, uc) {
    const n = d.clone().normalize(), a = uc ? p.clone().addScaledVector(n, -L) : p.clone(), h = Math.min(.26, L * .4), b = a.clone().addScaledVector(n, L), m = b.clone().addScaledVector(n, -h)
    mil(g, a, m, .036, c, 'cyl', true); mil(g, m, b, .105, c, 'cone', true)
    return uc ? a : b
  }
  function donme(g, p, ax, sgn, c) {
    const n = ax.clone().normalize().multiplyScalar(sgn), q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n), r = .5, h = new T.Group(); h.position.copy(p); h.quaternion.copy(q); g.add(h)
    const at = t => V(r * Math.cos(t), r * Math.sin(t), 0), t0 = -.6, t1 = 3.6
    const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at(t0 + (t1 - t0) * i / 23))), 48, .034, 8), mat(c, solgun, true)); h.add(m)
    const e = at(t1), t = V(-Math.sin(t1), Math.cos(t1), 0); mil(h, e, e.clone().addScaledVector(t, .27), .11, c, 'cone', true)
    return p.clone().add(at(1.9).applyQuaternion(q).multiplyScalar(1.35))
  }

  /**
   * d: { iso:Set|null, oklar:[{p,F,buyukluk,ad,tur,uc}], momentler:[{p,ax,isaret,ad,tur}], yayili:[{...}], renkli:bool, kesit:{p,u}, olcu:bool }
   */
  function ciz(s, r, d) {
    S = s; R = r; cancelAnimationFrame(anim)
    zup = s.dim === 3 && (s.up ?? 'z') === 'z'
    world.traverse(o => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose() }); world.clear(); overlay.replaceChildren(); labels = []; gruplar = {}
    // Kapsayan kutu
    const kutu3 = new T.Box3(), use = d.iso ? noktalar(d.iso) : tumNoktalar()
    ctr = V(); k = 1; for (const p of use) kutu3.expandByPoint(m3(p))
    const c0 = kutu3.getCenter(V()), sz = kutu3.getSize(V()), enb = Math.max(sz.x / 6.4, sz.y / 3.9, sz.z / 5, 1e-9)
    ctr = c0; k = enb < 1e-6 ? 1 : 1 / enb
    if (d.iso && use.length < 2) k = 1 / Math.max(1e-6, ...tumBoy()) * 6
    altY = Math.min(...Object.values(r.P).map(p => pos(p).y)); yaricap = 1
    if (s.dim === 3 && !d.iso) { const g = new T.GridHelper(16, 16, 0x8c98a2, 0x8c98a2); g.material.transparent = true; g.material.opacity = .22; g.position.y = altY - .12; world.add(g) }

    for (const b of Object.keys(s.bodies)) {
      if (d.iso && !d.iso.has(b)) continue
      const g = new T.Group(); world.add(g); gruplar[b] = g
      const sh = cismi(s, b).shape
      if (sh?.length) for (const q of sh) sekil(g, q, 'steel')
      else if (cismi(s, b).type === 'rigid') varsayilanSekil(g, b)
      if (cismi(s, b).type === 'particle' && !sh?.length) { const p = [...R.unknowns, ...R.knowns].flatMap(u => u.parts).find(t => t.body === b)?.r; if (p) mil(g, pos(p).add(V(0, 0, -.13)), pos(p).add(V(0, 0, .13)), .13, RENK.navy) }
    }
    if (d.iso) for (const c of s.connections) if (c.b && d.iso.has(c.a) && d.iso.has(c.b)) { const g = gruplar['_' + c.id] = new T.Group(); world.add(g); if (c.type === 'link' || c.type === 'cable') g.add(eleman(c)); else if (c.at) { const p = pos(pt(c.at)); mil(g, p.clone().add(V(0, 0, -.2)), p.clone().add(V(0, 0, .2)), .085, RENK.navy) } }
    if (!d.iso) {
      for (const q of s.scenery ?? []) sekil(world, q, 'concrete')
      for (const c of s.connections) {
        const v = R.scope[c.id + '.T'], rk = d.renkli && v !== undefined && !c.spring ? (Math.abs(v) < 1e-6 * maks() ? OK.notr : v > 0 ? OK.cekme : OK.basi) : undefined
        if (c.type === 'link' || c.type === 'cable') eleman(c, rk)
        else if (c.type === 'rope') { const g = new T.Group(); world.add(g); if (c.route) { const ps = c.route.map(p => pos(pt(p))); for (let i = 1; i < ps.length; i++) mil(g, ps[i - 1], ps[i], .026, rk ?? RENK.navy) } else for (const p of c.pulls) if ('toward' in p) mil(g, pos(pt(p.at)), pos(pt(p.toward)), .026, rk ?? RENK.navy) }
        else if (!c.b || c.b === 'ground') {
          const p = pos(pt(c.at ?? [0, 0, 0])), n = c.side ? m3(pt(c.side)) : V(0, 1, 0)
          if (c.type === 'roller') zemin(p, m3(pt(c.normal)), 'roller')
          else if (c.type === 'pin') zemin(p, n, 'pin')
          else if (c.type === 'fixed') zemin(p, n, 'fixed')
          else if (c.type === 'bearing') { const a = m3(pt(c.axis)).normalize(); const t = new T.Mesh(new T.TorusGeometry(.2, .08, 12, 28), mat(RENK.navy)); t.position.copy(p); t.quaternion.setFromUnitVectors(V(0, 0, 1), a); world.add(t); kutu(world, p.clone().add(V(0, -.34, 0)), .5, .2, .4, RENK.concrete) }
        } else if (c.type === 'pin' || c.type === 'fixed') { const p = pos(pt(c.at)); if (s.dim === 2) mil(world, p.clone().add(V(0, 0, -.2)), p.clone().add(V(0, 0, .2)), .085, RENK.navy); else top_(world, p, .12, RENK.navy) }
      }
    }
    // Oklar
    const enBuyuk = Math.max(1e-12, ...(d.oklar ?? []).map(o => o.buyukluk ?? 0)), gA = d.iso ? new T.Group() : world
    if (d.iso) { world.add(gA); gruplar._ok = gA }
    for (const o of d.oklar ?? []) {
      if (o.buyukluk !== undefined && o.buyukluk < enBuyuk * 1e-6) continue
      const L = o.buyukluk === undefined ? 1.15 : .45 + 1.05 * o.buyukluk / enBuyuk, f = m3(o.F), p = pos(o.p).add(V(0, 0, s.dim === 2 ? .3 : 0)), e = ok(gA, p, f, L, OK[o.tur], o.uc)
      const n = f.clone().normalize(), out = o.uc ? n.clone().negate() : n
      tag(e, o.ad, 'kuv', 3, out.x * 17 + (Math.abs(out.x) < .3 ? 15 : 0), -out.y * 15, OK[o.tur])
    }
    for (const q of d.yayili ?? []) {
      const a = pos(q.p), b = pos(q.q), u = m3(q.u).normalize(), mx = Math.max(Math.abs(q.a), Math.abs(q.b), 1e-9), z = V(0, 0, s.dim === 2 ? .12 : 0), n = Math.max(5, Math.round(a.distanceTo(b) / .5)), uc = []
      for (let i = 0; i <= n; i++) { const t = i / n, w = q.a + (q.b - q.a) * t, h = 1.05 * w / mx, c = a.clone().lerp(b, t).add(z).addScaledVector(u, -.12); uc.push(c.clone().addScaledVector(u, -h)); if (Math.abs(h) > .12) ok(gA, c, u.clone().multiplyScalar(Math.sign(h)), Math.abs(h), OK.yuk, true) }
      for (let i = 1; i < uc.length; i++) mil(gA, uc[i - 1], uc[i], .02, OK.yuk, 'cyl', true)
      tag(Math.abs(q.b) >= Math.abs(q.a) ? uc.at(-1) : uc[0], q.ad, 'kuv', 3, 0, -14, OK.yuk)
    }
    for (const o of d.momentler ?? []) tag(donme(gA, pos(o.p).add(V(0, 0, s.dim === 2 ? .32 : 0)), m3(o.ax), o.isaret, OK[o.tur]), o.ad, 'kuv', 3, 0, 0, OK[o.tur])
    // Nokta adları, ölçüler, açılar
    const kul = new Set(); for (const c of s.connections) for (const p of [c.at, c.from, c.to]) if (typeof p === 'string') kul.add(p)
    for (const l of s.loads ?? []) if (typeof l.at === 'string') kul.add(l.at)
    for (const n of s.labels ?? [...kul].filter(n => /^\p{Lu}'?$/u.test(n))) if (R.P[n] && (!d.iso || use.some(p => len(sub(p, R.P[n])) < 1e-9))) tag(pos(R.P[n]).add(V(0, 0, .2)), n, 'nok', 2, -15, 17)
    if (!d.iso && d.olcu !== false) for (const o of s.dims ?? []) {
      const A = pt(o.from), B = pt(o.to), f = m3((o.offset ?? [0, 0, 0]).length === 2 ? [...o.offset, 0] : o.offset ?? [0, 0, 0]), a = pos(A).add(f), b = pos(B).add(f), u = b.clone().sub(a).normalize(), t = Math.abs(u.y) > .7 ? V(.12, 0, 0) : V(0, .12, 0)
      if (a.distanceTo(b) < .05) continue
      mil(world, a, b, .011, OK.notr, 'cyl', true); for (const p of [a, b]) mil(world, p.clone().sub(t), p.clone().add(t), .011, OK.notr, 'cyl', true)
      tag(a.clone().lerp(b, .5), o.text ?? len(sub(B, A)).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ' + (s.units?.length ?? 'm'), 'olc', 1)
    }
    for (const o of s.angles ?? []) {
      const at = pt(o.at); if (d.iso && !use.some(p => len(sub(p, at)) < 1e-9)) continue
      const yon = x => typeof x === 'string' ? sub(R.P[x], at) : pt(x), a = m3(yon(o.from)).normalize(), b = m3(yon(o.to)).normalize(), t = a.angleTo(b)
      if (t < .02) continue
      const q = new T.Quaternion().setFromUnitVectors(a, b), P = i => a.clone().applyQuaternion(new T.Quaternion().slerp(q, i)).multiplyScalar(.75).add(pos(at)).add(V(0, 0, .16))
      for (let i = 0; i < 16; i++) mil(world, P(i / 16), P((i + 1) / 16), .015, OK.notr, 'cyl', true)
      mil(world, pos(at).add(V(0, 0, .16)), pos(at).addScaledVector(a, 1).add(V(0, 0, .16)), .01, OK.notr, 'cyl', true)
      tag(P(.5).sub(pos(at)).multiplyScalar(1.5).add(pos(at)), (t * 180 / Math.PI).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + '°', 'olc', 1)
    }
    if (d.kesit) { const p = pos(d.kesit.p), u = m3(d.kesit.u).normalize(), m = new T.Mesh(geo.box, mat(OK.cekme, .28, true)); m.scale.set(.03, 1.5, 1); m.position.copy(p); m.quaternion.setFromUnitVectors(V(1, 0, 0), u); world.add(m) }
    const kam = (d.iso ? [...d.iso].join() : '') + s.id + s.title + d.on
    boyut(use, d)
    if (kam !== sonKam) { sonKam = kam; ortala(d.on) } else boyutla()
  }
  const maks = () => Math.max(1e-9, ...R.unknowns.map(u => Math.abs(u.value)))
  function tumNoktalar() { const o = []; for (const u of [...R.unknowns, ...R.knowns]) for (const t of u.parts) if (t.r) o.push(t.r); for (const c of S.connections) for (const p of [c.from, c.to, c.at]) if (p) o.push(pt(p)); return o.concat(sekilNoktalari(Object.keys(S.bodies))) }
  const tumBoy = () => { const b = new T.Box3(); tumNoktalar().forEach(p => b.expandByPoint(m3(p))); const z = b.getSize(V()); return [z.x, z.y * 1.6, z.z] }
  function noktalar(set) { const o = []; for (const u of [...R.unknowns, ...R.knowns]) for (const t of u.parts) if (set.has(t.body) && t.r && !o.some(p => len(sub(p, t.r)) < 1e-9)) o.push(t.r); for (const l of R.knowns) if (l.spread && set.has(l.parts[0].body)) o.push(l.spread.p, l.spread.q); return o.length < 2 ? o : o.concat(sekilNoktalari([...set])) }
  function sekilNoktalari(bs) { const o = []; for (const b of bs) for (const q of cismi(S, b).shape ?? []) for (const key of ['bar', 'tube', 'cyl', 'plate', 'cone']) for (const p of q[key] ?? []) o.push(pt(p)); for (const b of bs) for (const q of cismi(S, b).shape ?? []) for (const key of ['box', 'ball', 'disk']) if (q[key]) o.push(pt(q[key])); return o }
  let gen = 6, yuk = 4
  function boyut(use, d) { const b = new T.Box3(); use.forEach(p => b.expandByPoint(pos(p))); const z = b.getSize(V()); gen = Math.max(5.2, Math.max(z.x, z.z * .9) + 2.9); yuk = Math.max(4.6, z.y + (S.dim === 3 ? 3.4 : 3)) }
  function boyutla() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return
    const a = w / h, t = Math.max(gen / a, yuk) / 2
    cam.top = t; cam.bottom = -t; cam.left = -t * a; cam.right = t * a; cam.updateProjectionMatrix(); ren.setSize(w, h); render()
  }
  function ortala(on = false) {
    if (!S) return
    cam.position.set(...(on ? [0, 0, 40] : S.dim === 3 ? [13, 15, 34] : [9, 7, 38])); cam.zoom = 1; orbit.target.set(0, 0, 0); cam.lookAt(0, 0, 0); orbit.update(); boyutla()
  }
  function render() {
    ren.render(scene, cam)
    const w = host.clientWidth, h = host.clientHeight, put = [], yer = [[0, 0], [0, -22], [0, 22], [26, 0], [-26, 0], [26, -20], [-26, -20], [26, 20], [-26, 20], [0, -42], [0, 42]]
    for (const l of [...labels].sort((a, b) => b.on - a.on)) {
      const q = l.p.clone(); if (l.g) l.g.localToWorld(q); q.project(cam)
      const x = (1 + q.x) * w / 2 + l.dx, y = (1 - q.y) * h / 2 + l.dy
      l.e.hidden = false
      const a = l.e.offsetWidth / 2 + 2, b = l.e.offsetHeight / 2 + 1
      let ok_ = false
      for (const [ox, oy] of yer) {
        const X = Math.max(a + 4, Math.min(w - a - 4, x + ox)), Y = Math.max(b + 4, Math.min(h - b - 4, y + oy))
        if (!put.some(r => Math.abs(r.X - X) < r.a + a && Math.abs(r.Y - Y) < r.b + b)) { put.push({ X, Y, a, b }); l.e.style.transform = `translate(${X}px,${Y}px) translate(-50%,-50%)`; ok_ = true; break }
      }
      if (!ok_) l.e.hidden = true
    }
  }
  /** Eksik kuvvet yüzünden cismin kayması veya dönmesi. */
  function kay(kayma, bitince) {
    cancelAnimationFrame(anim)
    const gs = Object.entries(gruplar).map(([, g]) => g), az = matchMedia('(prefers-reduced-motion: reduce)').matches
    const f = kayma.F ? m3(kayma.F).normalize().multiplyScalar(1.5) : V(), ax = kayma.M ? m3(kayma.M).normalize() : null, t0 = performance.now(), sure = az ? 700 : 1500
    for (const l of labels) l.e.style.opacity = 0
    const adim = now => {
      const t = Math.min(1, (now - t0) / sure), e = az ? 1 : t < .72 ? (t / .72) ** 2 : 1 - ((t - .72) / .28) ** .6
      for (const g of gs) { g.position.copy(f).multiplyScalar(e); if (ax && !kayma.F) g.quaternion.setFromAxisAngle(ax, .5 * e) }
      ren.render(scene, cam)
      if (t < 1) anim = requestAnimationFrame(adim)
      else { for (const g of gs) { g.position.set(0, 0, 0); g.quaternion.identity() } for (const l of labels) l.e.style.opacity = ''; render(); bitince?.() }
    }
    anim = requestAnimationFrame(adim)
  }
  orbit.addEventListener('change', render)
  new ResizeObserver(boyutla).observe(host)
  return { ciz, ortala, kay, render }
}
