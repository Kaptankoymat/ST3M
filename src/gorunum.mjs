// Three.js görünümü. Aynı sahneyi iki pencerede çizer: sistem ve serbest cisim. Yük okları tutulup çekilebilir.
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { hesapla } from './ifade.mjs'
import { G, cismi, cross, sub, len } from './motor.mjs'
import { iskelet } from './iskelet.mjs'

const RENK = { steel: 0x6d7f8d, navy: 0x2a3a49, light: 0xc3cdd4, orange: 0xf08a1d, teal: 0x159c8c, wood: 0xc08a52, red: 0xc8402f, blue: 0x3f78c9, green: 0x5c9458, concrete: 0xa9a59c, white: 0xf3f1ec, black: 0x23282d, yellow: 0xf0c33c }
export const OK = { yuk: 0xe2541b, tepki: 0x7a4fd0, cekme: 0x1f6fe0, basi: 0xd1264f, notr: 0x7b8790 }
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const UP = V(0, 1, 0), TABAN = .3, ENUZUN = 2.7

/** "T_AC 102 N" → T, alt simge AC, sonra değer */
export function altYazi(e, text) {
  for (const w of String(text).split(/(\s+|[()·])/)) {
    const m = /^([\p{L}Σ]{1,2})_([\p{L}\p{N},]+)$/u.exec(w)
    if (m) { const b = document.createElement('sub'); b.textContent = m[2]; e.append(m[1], b) } else e.append(w)
  }
  return e
}

export function gorunumKur(host, olay = {}) {
  let ren
  try { ren = new T.WebGLRenderer({ alpha: true, antialias: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 2)) } catch { return null }
  const overlay = document.createElement('div'); overlay.className = 'etiketler'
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
  let S, R, ctr = V(), k = 1, sira3 = [0, 1, 2], labels = [], tutamak = [], solgun = 1, altY = 0, gen = 6, yuk = 4, sahip = null, sira = 1, vurgu = false, yanPay = 0

  const m3 = a => V(a[sira3[0]], a[sira3[1]], a[sira3[2]])
  const geri = v => { const o = []; [v.x, v.y, v.z].forEach((x, i) => { o[sira3[i]] = x }); return o }
  const pos = a => m3(a).sub(ctr).multiplyScalar(k)
  const ters = v => geri(v.clone().multiplyScalar(1 / k).add(ctr))
  const num = x => hesapla(x, R.scope ?? { g: G, ...R.vals })
  const pt = p => typeof p === 'string' ? R.P[p] : [num(p[0] ?? 0), num(p[1] ?? 0), num(p[2] ?? 0)]
  const renk = (c, d) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : RENK[c] ?? RENK[d]

  // --- Temel parçalar
  function mesh(g, ge, c, p, flat) { const m = new T.Mesh(ge, mat(vurgu ? OK.yuk : c, solgun, flat)); m.position.copy(p); m.userData.b = sahip; if (flat) m.renderOrder = sira++; g.add(m); return m }
  function kutu(g, p, x, y, z, c) { const m = mesh(g, geo.box, c, p); m.scale.set(x, y, z); return m }
  function top_(g, p, r, c, flat) { const m = mesh(g, geo.ball, c, p, flat); m.scale.setScalar(r); return m }
  function mil(g, a, b, r, c, ge = 'cyl', flat = false) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-9) return
    const m = mesh(g, geo[ge], c, a.clone().lerp(b, .5), flat)
    m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / L)); return m
  }
  function lama(g, a, b, w, c, t = .2) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-9) return
    const x = d.clone().normalize(), z = Math.abs(x.z) > .95 ? V(0, 1, 0) : V(0, 0, 1).addScaledVector(x, -x.z).normalize(), y = z.clone().cross(x)
    const m = kutu(g, a.clone().lerp(b, .5), L + w * .5, w, t, c); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); return m
  }
  function tag(p, text, cls = '', on = 0, dx = 0, dy = 0, renk_, key, yon) {
    const e = document.createElement('div'); e.className = 'et ' + cls
    altYazi(e, text)
    if (renk_ !== undefined) e.style.setProperty('--r', '#' + renk_.toString(16).padStart(6, '0'))
    if (key) { e.dataset.key = key; e.onpointerenter = () => olay.uzerinde?.(key); e.onpointerleave = () => olay.uzerinde?.(null) }
    overlay.append(e); labels.push({ p, e, on, dx, dy, yon, sabit: cls.includes('halka') }); return e
  }
  /** Üstüne yeni değer yazılabilen etiket. */
  function yazilir(e, tip, id) { if (!olay.duzenle) return; e.classList.add('duz'); e.title = 'Değeri değiştir'; e.tabIndex = 0; e.setAttribute('role', 'button'); e.onclick = () => olay.duzenle({ tip, id }, e); e.onkeydown = q => { if (q.key === 'Enter' || q.key === ' ') { q.preventDefault(); e.onclick() } } }
  function sekil(g, q, ana) {
    const w = q.w !== undefined ? num(q.w) * k : undefined, r = q.r !== undefined ? num(q.r) * k : undefined, c = renk(q.c, ana)
    if (q.bar) for (let i = 1; i < q.bar.length; i++) lama(g, pos(pt(q.bar[i - 1])), pos(pt(q.bar[i])), Math.max(w ?? .17, .05), c, Math.max(.12, Math.min(.36, w ?? .2)))
    if (q.cyl) for (let i = 1; i < q.cyl.length; i++) mil(g, pos(pt(q.cyl[i - 1])), pos(pt(q.cyl[i])), r ?? .09, c)
    if (q.cone) mil(g, pos(pt(q.cone[0])), pos(pt(q.cone[1])), r ?? .2, c, 'cone')
    if (q.tube) {
      const ps = q.tube.map(p => pos(pt(p)))
      if (ps.length === 2) mil(g, ps[0], ps[1], r ?? .06, c)
      else mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps, false, 'centripetal'), 24 * ps.length, r ?? .06, 12), c, V())
      for (const p of [ps[0], ps.at(-1)]) top_(g, p, r ?? .06, c)
    }
    if (q.ball) top_(g, pos(pt(q.ball)), r ?? .15, c)
    if (q.box) { const z = q.size.map(x => num(x) * k), a = sira3.map(i => z[i]), m = kutu(g, pos(pt(q.box)), a[0], a[1], a[2] || .3, c); if (q.turn) m.rotation.z = num(q.turn) * Math.PI / 180 }
    if (q.disk) { const o = pos(pt(q.disk)), n = m3(q.axis ? pt(q.axis) : [0, 0, 1]).normalize().multiplyScalar(w ? w / 2 : .13); mil(g, o.clone().sub(n), o.clone().add(n), r ?? .3, c); mil(g, o.clone().addScaledVector(n, -1.1), o.clone().addScaledVector(n, 1.1), (r ?? .3) * .2, RENK.navy) }
    if (q.plate) {
      const ps = q.plate.map(p => pos(pt(p))), t = w ?? .12, a = ps[1].clone().sub(ps[0]).normalize(), n = a.clone().cross(ps[2].clone().sub(ps[0])).normalize(), b = n.clone().cross(a)
      const sh = new T.Shape(ps.map(p => { const d = p.clone().sub(ps[0]); return new T.Vector2(d.dot(a), d.dot(b)) }))
      const m = mesh(g, new T.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }), c, ps[0].clone().addScaledVector(n, -t / 2)); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(a, b, n))
    }
  }
  const temaslar = b => { const ps = []; for (const u of [...R.unknowns, ...R.knowns]) for (const t of u.parts) if (t.body === b && t.r && !ps.some(q => len(sub(t.r, q)) < 1e-9)) ps.push(t.r); return ps }
  function varsayilanSekil(g, b) {
    const ps = temaslar(b); if (ps.length < 2) return
    let A = ps[0], B = ps[1]
    for (const p of ps) for (const q of ps) if (len(sub(p, q)) > len(sub(A, B))) { A = p; B = q }
    if (ps.every(p => len(cross(sub(p, A), sub(B, A))) < 1e-6 * len(sub(B, A)) ** 2)) return lama(g, pos(A), pos(B), .17, RENK.steel)
    const c = ps.reduce((a, p) => a.add(pos(p)), V()).multiplyScalar(1 / ps.length)
    for (const p of ps) lama(g, c, pos(p), .15, RENK.steel)
  }
  function zemin(p, n, tip) {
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
    for (let i = 0; i <= n * 14; i++) { const t = i / (n * 14), q = t * n * 2 * Math.PI; ps.push(V(L * (.12 + .76 * t), .13 * Math.sin(q), .13 * Math.cos(q))) }
    ps.push(V(L * .9, 0, 0), V(L, 0, 0))
    mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(ps), 300, .024, 6), RENK.teal, a).quaternion.setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize())
  }
  function eleman(c, rk) {
    const a = pos(pt(c.from)), b = pos(pt(c.to))
    if (c.spring) yay(world, a, b)
    else if (c.look === 'piston') { const m = a.clone().lerp(b, .45); mil(world, a, m, .045, rk ?? RENK.light); mil(world, m, b, .085, rk ?? RENK.navy); mil(world, m, m.clone().lerp(b, .06), .1, RENK.steel) }
    else if (c.type === 'cable') mil(world, a, b, .026, rk ?? RENK.navy)
    else lama(world, a, b, .13, rk ?? RENK.steel, .14)
    if (!c.b || c.b === 'ground') {
      const d = a.clone().sub(b).normalize(), ax = ['x', 'y', 'z'].sort((p, q) => Math.abs(d[q]) - Math.abs(d[p])); let n = V(); n[ax[0]] = Math.sign(d[ax[0]])
      if (Math.abs(b.y - altY) < 1e-6 && d.y > .05) n = V(0, 1, 0)
      if (c.side) n = m3(pt(c.side))
      zemin(b, n, c.type === 'cable' || c.spring ? 'halka' : 'pin')
    }
  }
  function baglanti(c, rk) {
    if (c.type === 'link' || c.type === 'cable') return eleman(c, rk)
    if (c.type === 'rope') { const seg = c.route ? c.route.map(p => pos(pt(p))) : null; if (seg) for (let i = 1; i < seg.length; i++) mil(world, seg[i - 1], seg[i], .026, rk ?? RENK.navy); else for (const p of c.pulls) if ('toward' in p) mil(world, pos(pt(p.at)), pos(pt(p.toward)), .026, rk ?? RENK.navy); return }
    if (c.type === 'force' || c.type === 'moment') return
    const p = pos(pt(c.at))
    if (c.b && c.b !== 'ground') { if (c.type === 'roller') return; if (S.dim === 2) mil(world, p.clone().add(V(0, 0, -.2)), p.clone().add(V(0, 0, .2)), .085, RENK.navy); else top_(world, p, .12, RENK.navy); return }
    if (c.type === 'bearing') { const t = mesh(world, new T.TorusGeometry(.2, .08, 12, 28), RENK.navy, p); t.quaternion.setFromUnitVectors(V(0, 0, 1), m3(pt(c.axis)).normalize()); kutu(world, p.clone().add(V(0, -.34, 0)), .5, .2, .4, RENK.concrete); return }
    zemin(p, c.type === 'roller' ? m3(pt(c.normal)) : c.side ? m3(pt(c.side)) : V(0, 1, 0), c.type)
  }

  // --- Oklar
  /** uc=true ise ucu noktaya değer (iter), değilse noktadan çıkar (çeker). Dönen değer okun serbest ucu. */
  function ok(p, d, L, c, uc, kalin = 1) {
    const n = d.clone().normalize(), a = uc ? p.clone().addScaledVector(n, -L) : p.clone(), h = Math.min(.28, L * .5), b = a.clone().addScaledVector(n, L), m = b.clone().addScaledVector(n, -h)
    mil(world, a, m, .036 * kalin, c, 'cyl', true); mil(world, m, b, .11 * kalin, c, 'cone', true)
    return uc ? a : b
  }
  function donme(p, ax, sgn, c) {
    const n = ax.clone().normalize().multiplyScalar(sgn), q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n), r = .5, h = new T.Group(); h.position.copy(p); h.quaternion.copy(q); world.add(h)
    const at = t => V(r * Math.cos(t), r * Math.sin(t), 0), t1 = 3.6
    mesh(h, new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at(-.6 + (t1 + .6) * i / 23))), 48, .034, 8), c, V(), true)
    const e = at(t1); mil(h, e, e.clone().add(V(-Math.sin(t1), Math.cos(t1), 0).multiplyScalar(.27)), .11, c, 'cone', true)
    return p.clone().add(at(1.9).applyQuaternion(q).multiplyScalar(1.35))
  }

  // --- Çerçeve: ölçek açılışta bir kez belirlenir, çekerken sabit kalır
  function sekilNoktalari(bs) { const o = []; for (const b of bs) for (const q of cismi(S, b).shape ?? []) { for (const key of ['bar', 'tube', 'cyl', 'plate', 'cone']) for (const p of q[key] ?? []) o.push(pt(p)); for (const key of ['ball', 'disk']) if (q[key]) o.push(pt(q[key])); if (q.box) { const c = pt(q.box), z = q.size.map(num); o.push(c.map((x, i) => x - (z[i] ?? 0) / 2), c.map((x, i) => x + (z[i] ?? 0) / 2)) } } return o }
  function hepsi() { const o = sekilNoktalari(Object.keys(S.bodies)); for (const b of Object.keys(S.bodies)) o.push(...temaslar(b)); for (const c of S.connections) for (const p of [c.from, c.to, c.at]) if (p) o.push(pt(p)); if (S.taslak) o.push(...Object.values(R.P)); return o }
  const kapsa = ps => { const b = new T.Box3(); ps.forEach(p => b.expandByPoint(m3(p))); return { c: b.getCenter(V()), z: b.getSize(V()) } }
  function cerceve(s, r, iso, acikalsin) {
    S = s; R = r; sira3 = s.dim === 3 ? { x: [2, 0, 1], y: [0, 1, 2], z: [1, 2, 0] }[s.up ?? 'z'] : [0, 1, 2]
    const A = kapsa(hepsi()), boy = z => Math.max(z.x / 6.4, z.y / 3.9, z.z / 5, 1e-9)
    let yatay = false; ctr = A.c; k = 1 / boy(A.z); let z = A.z.clone().multiplyScalar(k)
    // Küçük bir parça seçildiyse ona yaklaş; yön aynı kalır
    if (iso) { const ps = [...iso].flatMap(b => { const q = iskelet(s, r, b); return [...temaslar(b), ...q.cizgi.flat(), ...q.daire.flatMap(d => [-1, 1].flatMap(t => [0, 1, 2].map(i => d.c.map((x, j) => x + (i === j ? t * d.r : 0)))))] }), B = kapsa(ps); yatay = s.dim === 2 && [...r.unknowns, ...r.knowns].some(u => u.parts.some(t => iso.has(t.body) && t.F && Math.abs(t.F[0] * (u.value ?? 1)) > 1e-6)); ctr = B.c; k = Math.min(1 / Math.max(boy(B.z), yatay ? B.z.x / 4.8 : 0, 1e-9), k * 2.2); z = B.z.multiplyScalar(k).max(V(1, 1, 1)) }
    // Serbest cisimde yanlara uzanan oklara ve adlarına yer kalsın
    if (olay.serbest) { gen = Math.max(5.6, Math.max(z.x, z.z * .9) + (yatay ? 7.6 : 3.9)); yuk = Math.max(4.8, z.y + 4.2); yanPay = yatay ? z.x + 4.4 : 0; return acikalsin && !karsidan() ? boyutla() : ortala() }
    gen = Math.max(5.6, Math.max(z.x, z.z * .9) + 3.3); yuk = Math.max(4.8, z.y + 4)
    acikalsin ? boyutla() : ortala()
  }

  /** Serbest cisim: hacim ve çevre yok, yalnız parçanın çizgisi ve kuvvetlerin değdiği noktalar. */
  function cizgiCiz(iso) {
    const m = getComputedStyle(host).color.match(/[\d.]+/g)?.slice(0, 3).map(Number), ink = m?.length === 3 ? m[0] << 16 | m[1] << 8 | m[2] : OK.notr, hat = (a, b, w = .032) => mil(world, a, b, w, ink)
    for (const b of iso) {
      const q = iskelet(S, R, b); sahip = b
      for (const [x, y] of q.cizgi) hat(pos(x), pos(y))
      for (const c of q.daire) { const o = mesh(world, new T.TorusGeometry(c.r * k, .026, 8, 72), ink, pos(c.c)); o.quaternion.setFromUnitVectors(V(0, 0, 1), m3(c.n).normalize()) }
      for (const p of q.nokta) top_(world, pos(p), .06, ink)
    }
    sahip = null
    // Birlikte ayrılan parçaların arasındaki çubuk ve ipler
    for (const c of S.connections) if (['link', 'cable'].includes(c.type) && iso.has(c.a) && iso.has(c.b)) hat(pos(duz2(pt(c.from))), pos(duz2(pt(c.to))), .02)
      else if (c.type === 'rope' && c.pulls.filter(p => p.body && p.body !== 'ground').every(p => iso.has(p.body))) { const g = c.route ? c.route.slice(1).map((p, i) => [c.route[i], p]) : c.pulls.filter(p => 'toward' in p).map(p => [p.at, p.toward]); for (const [a, b] of g) hat(pos(duz2(pt(a))), pos(duz2(pt(b))), .02) }
  }
  /** Bir noktadan çıkan çizgi ve okların yönleri */
  function yonler(p, d) {
    const o = [], P = duz2(p)
    for (const b of d.iso) for (const [x, y] of iskelet(S, R, b).cizgi) { const L = len(sub(y, x)); if (len(cross(sub(P, x), sub(y, x))) < .01 * L * L) for (const q of [x, y]) if (len(sub(q, P)) > .02 * L && len(sub(P, x)) + len(sub(P, y)) < 1.01 * L) o.push(sub(q, P)) }
    for (const c of S.connections) if (['link', 'cable'].includes(c.type) && d.iso.has(c.a) && d.iso.has(c.b)) { const a = duz2(pt(c.from)), b = duz2(pt(c.to)); if (len(sub(a, P)) < 1e-9) o.push(sub(b, a)); if (len(sub(b, P)) < 1e-9) o.push(sub(a, b)) }
    for (const q of d.oklar ?? []) if (len(sub(duz2(q.p), P)) < 1e-9) o.push(q.uc ? q.F.map(x => -x) : q.F)
    return o
  }
  /** Nokta adı, çizgi ve okların arasındaki en boş tarafa yazılır. */
  function bosYon(p, d) {
    const A = yonler(p, d).map(v => Math.atan2(v[1], v[0])), fark = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), bos = t => Math.min(Math.PI, ...A.map(a => fark(a, t)))
    const t = [225, 315, 135, 45, 270, 90, 180, 0, 202, 247, 292, 337, 157, 112, 67, 22].map(x => x * Math.PI / 180).reduce((x, y) => bos(y) > bos(x) + .06 ? y : x)
    return [18 * Math.cos(t), -18 * Math.sin(t)]
  }
  const duz2 = p => S.dim === 2 ? [p[0], p[1], 0] : p
  /** 3B serbest cisimde yönler: x, y, z */
  function eksenCiz() {
    const ns = 'http://www.w3.org/2000/svg', e = (t, a, x) => { const q = document.createElementNS(ns, t); for (const n in a) q.setAttribute(n, a[n]); if (x) q.textContent = x; return q }
    const g = e('svg', { class: 'eksen', width: 84, height: 84, viewBox: '-42 -42 84 84', 'aria-hidden': 'true' })
    ;['x', 'y', 'z'].forEach((n, i) => { const v = m3([0, 1, 2].map(j => +(i === j))).transformDirection(cam.matrixWorldInverse), a = v.x * 26, b = -v.y * 26, l = Math.hypot(a, b) || 1; g.append(e('line', { x1: 0, y1: 0, x2: a, y2: b }), e('text', { x: a + a / l * 9, y: b + b / l * 9 + 4 }, n)) })
    host.querySelector('.eksen')?.remove(); host.append(g)
  }

  /** d: { iso, secili, oklar, momentler, yayili, renkli, halkalar, kesit } — iso: serbest cisim penceresi */
  function ciz(s, r, d) {
    S = s; R = r
    world.traverse(o => { if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose() }); world.clear(); overlay.replaceChildren(); labels = []; tutamak = []; sira = 1
    altY = Math.min(...Object.values(r.P).map(p => pos(p).y))
    const enb = Math.max(1e-9, ...r.unknowns.map(u => Math.abs(u.value)))
    if (s.dim === 3) { const g = new T.GridHelper(16, 16, 0x8c98a2, 0x8c98a2); g.material.transparent = true; g.material.opacity = d.iso ? .1 : .2; g.position.y = altY - .12; world.add(g) }
    const SOLUK = d.secili ? .38 : 1
    if (d.iso) cizgiCiz(d.iso)
    else for (const b of Object.keys(s.bodies)) {
      solgun = !d.secili || d.secili.has(b) ? 1 : SOLUK
      sahip = b
      const sh = cismi(s, b).shape
      if (sh?.length) sh.forEach((q, i) => { vurgu = d.yeni?.k === 'b:' + b && i === sh.length - 1; sekil(world, q, 'steel') })
      else if (cismi(s, b).type === 'rigid') { vurgu = d.yeni?.k === 'b:' + b; varsayilanSekil(world, b) }
      else { const p = temaslar(b)[0]; if (p) mil(world, pos(p).add(V(0, 0, -.13)), pos(p).add(V(0, 0, .13)), .13, RENK.navy) }
      vurgu = false
    }
    sahip = null
    if (!d.iso) for (const c of s.connections) {
      const v = r.scope[c.id + '.T'], rk = v !== undefined && !c.spring && s.connections.length > 1 ? (Math.abs(v) < 1e-6 * enb ? OK.notr : v > 0 ? OK.cekme : OK.basi) : undefined
      solgun = 1
      vurgu = d.yeni?.k === 'c:' + c.id; baglanti(c, rk); vurgu = false
    }
    solgun = 1
    if (!d.iso) for (const q of s.scenery ?? []) sekil(world, q, 'concrete')

    // Kurulurken noktalar önden görünür, parçalar üstlerine gelir
    if (s.taslak) for (const p of Object.values(r.P)) top_(world, pos(p), .06, OK.notr)
    const on = V(0, 0, s.dim === 2 ? .3 : 0)
    for (const o of d.oklar ?? []) {
      const L = Math.min(ENUZUN, TABAN + o.boy), f = m3(o.F), p = pos(d.iso ? duz2(o.p) : o.p).add(on), e = ok(p, f, L, OK[o.tur], o.uc)
      const n = f.clone().normalize(), out = o.uc ? n.clone().negate() : n
      const h = o.uc ? e : e.clone().addScaledVector(n, .2)
      // Çizginin üstüne binen okun adı yanına yazılır
      const yatik = Math.abs(n.x) >= Math.abs(n.y)
      const et = o.yan ? tag(p.clone().addScaledVector(out, L * .85), o.ad, 'kuv', 3, yatik ? 0 : 44, yatik ? -17 : 0, OK[o.tur], o.key) : tag(o.tut ? h.clone().addScaledVector(out, .15) : e, o.ad, 'kuv', 3, 0, 0, OK[o.tur], o.key, out); if (o.tut) yazilir(et, 'yuk', o.key)
      if (o.tut) { top_(world, h, .15, OK.yuk, true); top_(world, h.clone().add(V(0, 0, .1)), .07, 0xffffff, true); tutamak.push({ tip: 'uc', id: o.key, o: p, e: h, dir: n, uc: o.uc }) }
      if (o.kaydir) { top_(world, p, .1, OK.yuk, true); tutamak.push({ tip: 'nokta', id: o.kaydir.ad, e: p, seg: o.kaydir.seg.map(q => q.map(x => pos(x).add(on))) }) }
    }
    for (const q of d.yayili ?? []) {
      const a = pos(q.p), b = pos(q.q), u = m3(q.u).normalize(), z = V(0, 0, s.dim === 2 ? .12 : 0), n = Math.max(5, Math.round(a.distanceTo(b) / .5)), uc = []
      for (let i = 0; i <= n; i++) { const t = i / n, h = Math.min(ENUZUN, Math.max(-ENUZUN, (q.a + (q.b - q.a) * t) * q.olcek)), c = a.clone().lerp(b, t).add(z).addScaledVector(u, -.12); uc.push(c.clone().addScaledVector(u, -h)); if (Math.abs(h) > .1) ok(c, u.clone().multiplyScalar(Math.sign(h)), Math.abs(h), OK.yuk, true) }
      for (let i = 1; i < uc.length; i++) mil(world, uc[i - 1], uc[i], .02, OK.yuk, 'cyl', true)
      const son = Math.abs(q.b) >= Math.abs(q.a), e = son ? uc.at(-1) : uc[0], kok = (son ? b : a).clone().add(z).addScaledVector(u, -.12)
      const et = tag(e, q.ad, 'kuv', 3, 0, -20, OK.yuk, q.key); if (q.tut) yazilir(et, 'yuk', q.key)
      if (q.tut) { top_(world, e, .15, OK.yuk, true); top_(world, e.clone().add(V(0, 0, .1)), .07, 0xffffff, true); tutamak.push({ tip: 'yayili', id: q.key, o: kok, e, dir: u.clone().negate() }) }
    }
    for (const o of d.momentler ?? []) { const et = tag(donme(pos(o.p).add(on), m3(o.ax), o.isaret, OK[o.tur]), o.ad, 'kuv', 3, 0, 0, OK[o.tur], o.key); if (o.tut) yazilir(et, 'yuk', o.key) }
    for (const h of d.halkalar ?? []) tag(pos(h.p).add(on), '', 'halka', 9, 0, 0, OK[h.tur], h.key)

    // Nokta adları, ölçüler, açılar
    const kul = new Set(); for (const c of s.connections) for (const p of [c.at, c.from, c.to]) if (typeof p === 'string') kul.add(p)
    for (const l of s.loads ?? []) if (typeof l.at === 'string') kul.add(l.at)
    const tem = d.iso && [...d.iso].flatMap(temaslar)
    for (const n of s.labels ?? [...kul].filter(n => /^\p{Lu}'?$/u.test(n))) if (r.P[n] && (!d.iso || tem.some(p => len(sub(p, r.P[n])) < 1e-9))) tag(pos(r.P[n]).add(V(0, 0, .2)), n, 'nok', 2, ...(d.iso && s.dim === 2 ? bosYon(r.P[n], d) : [-16, 18]))
    if (!d.iso) {
      for (const [i, o] of (s.dims ?? []).entries()) {
        const A = pt(o.from), B = pt(o.to), of = o.offset ?? [0, 0, 0], f = m3([of[0], of[1], of[2] ?? 0]), a = pos(A).add(f), b = pos(B).add(f), u = b.clone().sub(a).normalize(), t = Math.abs(u.y) > .7 ? V(.12, 0, 0) : V(0, .12, 0)
        if (a.distanceTo(b) < .05) continue
        mil(world, a, b, .011, OK.notr); for (const p of [a, b]) mil(world, p.clone().sub(t), p.clone().add(t), .011, OK.notr)
        const et = tag(a.clone().lerp(b, .5), o.text ?? len(sub(B, A)).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' ' + (s.units?.length ?? 'm'), 'olc', 1); if (d.duz?.olcu.has(i)) yazilir(et, 'olcu', i)
      }
    }
    for (const [i, o] of (s.angles ?? []).entries()) {
      const at = pt(o.at); if (d.iso && !tem.some(p => len(sub(p, at)) < 1e-9)) continue
      // Serbest cisimde yalnız eğik bir kuvveti ya da parçanın kendi eğimini anlatan açı kalır
      if (d.iso) { const kol = x => typeof x === 'string' ? sub(r.P[x], at) : pt(x), Y = yonler(at, d).filter(v => v.filter(x => Math.abs(x) > 1e-6 * len(v)).length > 1); if (![o.from, o.to].some(x => Y.some(v => len(cross(v, kol(x))) < 1e-6 * len(v) * len(kol(x))))) continue }
      const yon = x => typeof x === 'string' ? sub(r.P[x], at) : pt(x), a = m3(yon(o.from)).normalize(), b = m3(yon(o.to)).normalize(), t = a.angleTo(b); if (t < .02) continue
      const q = new T.Quaternion().setFromUnitVectors(a, b), kk = pos(at).add(V(0, 0, .16)), P = i => a.clone().applyQuaternion(new T.Quaternion().slerp(q, i)).multiplyScalar(.75).add(kk)
      for (let i = 0; i < 14; i++) mil(world, P(i / 14), P((i + 1) / 14), .015, OK.notr, 'cyl', true)
      mil(world, kk, kk.clone().add(a), .01, OK.notr, 'cyl', true)
      const et = tag(P(.5).sub(kk).multiplyScalar(1.5).add(kk), (t * 180 / Math.PI).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + '°', 'olc', 1); if (d.duz?.aci.has(i)) yazilir(et, 'aci', i)
    }
    if (d.kesit) { const m = mesh(world, geo.box, OK.cekme, pos(d.kesit.p), true); m.material = mat(OK.cekme, .28, true); m.scale.set(.03, 1.5, 1); m.quaternion.setFromUnitVectors(V(1, 0, 0), m3(d.kesit.u).normalize()) }
    render()
  }

  // --- Kamera
  function boyutla() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return
    const a = w / h, en = yanPay ? Math.max(5.6, yanPay / (1 - Math.min(.45, 200 / w))) : gen, t = Math.max(en / a, yuk) / 2
    cam.top = t; cam.bottom = -t; cam.left = -t * a; cam.right = t * a; cam.updateProjectionMatrix(); ren.setSize(w, h); render()
  }
  let on_ = false
  function ortala(on = on_) { if (!S) return; on_ = on; const duz = karsidan(); orbit.enableRotate = !duz; cam.position.set(...(on || duz ? [0, 0, 40] : S.dim === 3 ? [13, 15, 34] : [7, 5.5, 38])); cam.zoom = 1; orbit.target.set(0, 0, 0); orbit.update(); boyutla() }
  /** Öteki pencere döndürülünce bu da aynı açıya gelir. */
  const karsidan = () => !!olay.serbest && S?.dim === 2
  function esle(p) { if (karsidan()) return; cam.position.copy(p); cam.lookAt(0, 0, 0); esleniyor = true; orbit.update(); esleniyor = false; render() }
  let esleniyor = false
  orbit.addEventListener('change', () => { render(); if (!esleniyor && !karsidan()) olay.dondu?.(cam.position) })
  function render() {
    if (!S) return
    ren.render(scene, cam)
    if (olay.serbest) S.dim === 3 ? eksenCiz() : host.querySelector('.eksen')?.remove()
    const w = host.clientWidth, h = host.clientHeight, put = [], yer = [[0, 0], [0, -22], [0, 22], [26, 0], [-26, 0], [28, -20], [-28, -20], [28, 20], [-28, 20], [0, -42], [0, 42], [52, 0], [-52, 0]]
    for (const l of [...labels].sort((a, b) => b.on - a.on)) {
      const q = l.p.clone().project(cam); let x = (1 + q.x) * w / 2 + l.dx, y = (1 - q.y) * h / 2 + l.dy
      if (l.sabit) { l.e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; continue }
      l.e.hidden = false
      const a = l.e.offsetWidth / 2 + 2, b = l.e.offsetHeight / 2 + 1
      if (l.yon) { const y3 = l.yon.clone().transformDirection(cam.matrixWorldInverse), n = Math.hypot(y3.x, y3.y); if (n > .15) { x += Math.max(-1, Math.min(1, y3.x / n * 2)) * (a + 5); y -= y3.y / n * (b + 5) } else y -= b + 8 }
      l.e.hidden = !yer.some(([ox, oy]) => {
        const X = Math.max(a + 4, Math.min(w - a - 4, x + ox)), Y = Math.max(b + 4, Math.min(h - b - 4, y + oy))
        if (put.some(r => Math.abs(r.X - X) < r.a + a && Math.abs(r.Y - Y) < r.b + b)) return false
        put.push({ X, Y, a, b }); l.e.style.transform = `translate(${X}px,${Y}px) translate(-50%,-50%)`; return true
      })
    }
  }
  /** Yeni bir model kurulurken önceki sahne ekranda kalmasın. */
  const temizle = () => { world.clear(); overlay.replaceChildren(); labels = []; tutamak = []; ren.render(scene, cam) }
  const isaretle = key => { for (const e of overlay.children) e.classList.toggle('par', !!key && e.dataset.key === key) }

  // --- Tutup çekme
  const ray = new T.Raycaster(), fare = new T.Vector2()
  let cek = null, bas = null
  const nerede = e => { const b = ren.domElement.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] }
  const ekran = p => { const q = p.clone().project(cam); return [(1 + q.x) * host.clientWidth / 2, (1 - q.y) * host.clientHeight / 2] }
  const isin = ([x, y]) => { fare.set(x / host.clientWidth * 2 - 1, 1 - y / host.clientHeight * 2); ray.setFromCamera(fare, cam); return ray.ray }
  function yakin(m, r = 24) { let best = null, d = r; for (const t of tutamak) { const [x, y] = ekran(t.e), q = Math.hypot(x - m[0], y - m[1]) - (t.tip === 'uc' ? 4 : 0); if (q < d) { d = q; best = t } } return best }
  /** Işına en yakın nokta: o + t·u */
  function dogruda(r, o, u) { const w = o.clone().sub(r.origin), b = u.dot(r.direction), d = u.dot(w), e = r.direction.dot(w), q = 1 - b * b; return q < 1e-6 ? 0 : (b * e - d) / q }
  function tasi(m) {
    const r = isin(m), t = cek
    if (t.tip === 'nokta') {
      let en = null
      for (const [a, b] of t.seg) { const u = b.clone().sub(a), L = u.length(); u.multiplyScalar(1 / L); const p = a.clone().addScaledVector(u, Math.min(L, Math.max(0, dogruda(r, a, u)))), q = r.distanceToPoint(p); if (!en || q < en.q) en = { p, q } }
      return olay.cek?.('nokta', t.id, ters(en.p.sub(V(0, 0, S.dim === 2 ? .3 : 0))))
    }
    if (t.tip === 'yayili') return olay.cek?.('yayili', t.id, dogruda(r, t.o, t.dir))
    let v
    if (S.dim === 2) { const q = r.intersectPlane(new T.Plane(V(0, 0, 1), -t.o.z), V()); if (!q) return; v = q.sub(t.o) } else { const d = t.uc ? t.dir.clone().negate() : t.dir; v = d.clone().multiplyScalar(dogruda(r, t.o, d)) }
    if (t.uc) v.negate()
    const L = v.length() - (t.uc ? 0 : .2); olay.cek?.('uc', t.id, geri(v.normalize()), Math.max(0, Math.min(ENUZUN, L) - TABAN))
  }
  let kare = 0
  host.addEventListener('pointerdown', e => {
    if (e.target !== ren.domElement || e.button) return
    const m = nerede(e); bas = m; cek = yakin(m, e.pointerType === 'touch' ? 34 : 24)
    if (cek) { e.stopPropagation(); e.preventDefault(); host.setPointerCapture(e.pointerId); host.classList.add('cekiyor'); olay.cekBasla?.(cek.id) }
  }, true)
  host.addEventListener('pointermove', e => {
    const m = nerede(e)
    if (!cek) { if (e.pointerType !== 'touch') ren.domElement.style.cursor = yakin(m) ? 'move' : ''; return }
    e.stopPropagation(); cancelAnimationFrame(kare); kare = requestAnimationFrame(() => cek && tasi(m))
  }, true)
  const birak = e => {
    if (cek) { cancelAnimationFrame(kare); if (e.type === 'pointerup') tasi(nerede(e)); cek = null; host.classList.remove('cekiyor'); e.stopPropagation(); olay.cekBitti?.(); return }
    const m = nerede(e); if (e.type !== 'pointerup' || !bas || Math.hypot(m[0] - bas[0], m[1] - bas[1]) > 5 || e.target !== ren.domElement) return
    isin(m); const h = ray.intersectObjects(world.children, true).find(x => x.object.userData.b); if (h) olay.sec?.(h.object.userData.b)
  }
  host.addEventListener('pointerup', birak, true); host.addEventListener('pointercancel', birak, true)
  new ResizeObserver(boyutla).observe(host)
  return { karsidan: () => Math.abs(cam.position.x) + Math.abs(cam.position.y) < 1e-6, ciz, cerceve, temizle, ortala, esle, isaretle, tutamaklar: () => tutamak.map(t => ({ tip: t.tip, id: t.id, xy: ekran(t.e) })) }
}
