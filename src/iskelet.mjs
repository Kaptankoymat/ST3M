// Serbest cisim çizgisi: parçanın çiziminden, kuvvetlerin değdiği noktaları birleştiren en sade çizgileri çıkarır.
import { hesapla } from './ifade.mjs'
import { cismi, add, sub, mul, dot, cross, len } from './motor.mjs'

const kis = (x, a, b) => Math.min(b, Math.max(a, x))
/** p noktasının [a,b] üzerindeki izdüşümü */
const uzerinde = (p, [a, b]) => { const d = sub(b, a), L = dot(d, d); return L < 1e-18 ? a : add(a, mul(d, kis(dot(sub(p, a), d) / L, 0, 1))) }
/** İki parçanın birbirine en yakın noktaları */
function enYakin(A, B) {
  const d1 = sub(A[1], A[0]), d2 = sub(B[1], B[0]), w = sub(A[0], B[0]), a = dot(d1, d1), e = dot(d2, d2), b = dot(d1, d2), c = dot(d1, w), f = dot(d2, w), n = a * e - b * b
  const aday = [A[0], A[1]].map(p => [p, uzerinde(p, B)]).concat([B[0], B[1]].map(p => [uzerinde(p, A), p]))
  if (n > 1e-12 * a * e) { const s = kis((b * f - c * e) / n, 0, 1), p = add(A[0], mul(d1, s)), q = uzerinde(p, B); aday.push([uzerinde(q, A), q]) }
  return aday.reduce((x, y) => len(sub(...y)) < len(sub(...x)) - 1e-12 ? y : x)
}

/** Dönen: { cizgi: [[p, q]], daire: [{ c, r, n }], nokta: [p] } — sahne koordinatlarında */
export function iskelet(s, r, b) {
  const num = x => hesapla(x, r.scope), duz = p => s.dim === 2 ? [p[0], p[1], 0] : p, pt = p => duz(typeof p === 'string' ? r.P[p] : [0, 1, 2].map(i => num(p[i] ?? 0)))
  const T = [], N = [], koy = (L, p) => { p = duz(p); if (!L.some(q => len(sub(p, q)) < 1e-9)) L.push(p) }
  for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) if (t.body === b && t.r) { if (u.spread) { koy(T, u.spread.p); koy(T, u.spread.q) } else { koy(T, t.r); koy(N, t.r) } }
  const C = cismi(s, b), sh = C.shape ?? [], out = { cizgi: [], daire: [], nokta: N }
  if (T.length < 2 && C.type === 'particle' || !T.length) return out
  if (C.line) return { ...out, cizgi: C.line.flatMap(l => l.slice(1).map((p, i) => [pt(l[i]), pt(p)])) }
  let boy = Math.max(0, ...T.flatMap(p => T.map(q => len(sub(p, q)))))
  const tol = Math.max(1e-9, .012 * boy)
  const el = sh.flatMap(q => ['bar', 'cyl', 'tube'].flatMap(k => q[k] ? q[k].slice(1).map((p, i) => [pt(q[k][i]), pt(p)]) : [])).filter(([p, q]) => len(sub(p, q)) > tol).map(u => ({ u, k: T.filter(p => len(sub(uzerinde(p, u), p)) < tol).map(p => uzerinde(p, u)), es: T.filter(p => len(sub(uzerinde(p, u), p)) < tol) }))
  const tutulan = T.filter(p => el.some(e => e.es.includes(p)))
  let parca = el
  if (tutulan.length < 2 || !el.some(e => e.k.length > 1) && el.length < 2) {
    const d = sh.find(q => q.disk && T.some(p => { const L = len(sub(p, pt(q.disk))); return L < tol || Math.abs(L - num(q.r ?? 0)) < tol }))
    if (d) return { ...out, daire: [{ c: pt(d.disk), r: num(d.r), n: d.axis ? pt(d.axis) : [0, 0, 1] }] }
    // Levha ve kutu: dış hattı çizilir
    const kutu = sh.filter(q => q.box).map(q => ({ c: pt(q.box), z: q.size.map(num), a: q.turn && s.dim === 2 ? num(q.turn) * Math.PI / 180 : 0 })).sort((x, y) => y.z[0] * y.z[1] - x.z[0] * x.z[1])[0], lev = sh.find(q => q.plate)
    let hat = []
    if (lev) { const p = lev.plate.map(pt); hat = p.map((q, i) => [q, p[(i + 1) % p.length]]) }
    else if (kutu) {
      const { c, z, a } = kutu, k = (x, y, t) => { const X = x * z[0] / 2, Y = y * z[1] / 2; return [c[0] + X * Math.cos(a) - Y * Math.sin(a), c[1] + X * Math.sin(a) + Y * Math.cos(a), s.dim === 2 ? 0 : c[2] + t * (z[2] ?? 0) / 2] }
      const yuz = t => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => k(x, y, t)), kapa = p => p.map((q, i) => [q, p[(i + 1) % 4]])
      hat = s.dim === 2 ? kapa(yuz(0)) : [...kapa(yuz(-1)), ...kapa(yuz(1)), ...yuz(-1).map((p, i) => [p, yuz(1)[i]])]
    }
    if (hat.length && T.length > 1 || hat.length && kutu) {
      const icinde = p => { const K = hat.flat(), en = i => Math.min(...K.map(q => q[i])) - tol <= p[i] && p[i] <= Math.max(...K.map(q => q[i])) + tol; return [0, 1, 2].every(en) }
      return { ...out, cizgi: [...hat, ...T.filter(p => !icinde(p)).map(p => [p, hat.map(h => uzerinde(p, h)).reduce((x, y) => len(sub(y, p)) < len(sub(x, p)) ? y : x)])] }
    }
    parca = []
  }
  // Çizginin tutmadığı noktalar kendi başına bir öğedir; hepsi en kısa yoldan birbirine bağlanır
  const oge = [...parca.map(e => ({ ...e, bag: [] })), ...T.filter(p => !parca.some(e => e.es.includes(p))).map(p => ({ u: [p, p], k: [p], es: [p], bag: [] }))]
  const kok = oge.map((_, i) => i), bul = i => kok[i] === i ? i : (kok[i] = bul(kok[i])), aday = []
  for (let i = 0; i < oge.length; i++) for (let j = i + 1; j < oge.length; j++) { const [p, q] = enYakin(oge[i].u, oge[j].u); aday.push({ i, j, p, q, L: len(sub(p, q)) }) }
  const bag = []; for (const a of aday.sort((x, y) => x.L - y.L)) if (bul(a.i) !== bul(a.j)) { kok[bul(a.i)] = bul(a.j); bag.push(a) }
  // Üzerinde kuvvet olmayan uçlar (süs, kanca, göbek) budanır
  let canli = new Set(oge.keys()), B = bag
  for (let dur = false; !dur;) { dur = true; for (const i of canli) if (!oge[i].k.length && B.filter(a => a.i === i || a.j === i).length < 2) { canli.delete(i); B = B.filter(a => a.i !== i && a.j !== i); dur = false } }
  for (const i of canli) {
    const { u, k } = oge[i], K = [...k, ...B.flatMap(a => a.i === i ? [a.p] : a.j === i ? [a.q] : [])], d = sub(u[1], u[0]), t = K.map(p => dot(sub(p, u[0]), d)), p = K[t.indexOf(Math.min(...t))], q = K[t.indexOf(Math.max(...t))]
    if (len(sub(p, q)) > tol) out.cizgi.push([p, q])
  }
  for (const a of B) if (a.L > tol) out.cizgi.push([a.p, a.q])
  return out
}

/** p noktasından d yönüne uzanan ok, parçanın çizgisiyle üst üste biner mi? */
export const binerMi = (cizgi, p, d) => cizgi.some(([a, b]) => {
  const L = len(sub(b, a)), u = mul(sub(b, a), 1 / L); if (len(cross(u, d)) > .3 * len(d) || len(sub(uzerinde(p, [a, b]), p)) > .01 * L) return false
  return [a, b].some(q => dot(sub(q, p), d) > .02 * L * len(d))
})

/** Bütün kuvvetler aynı noktadan mı geçiyor? */
export function tekNokta(r, b) { let ilk; for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) if (t.body === b && t.r) { if (!ilk) ilk = t.r; else if (len(sub(ilk, t.r)) > 1e-9) return false } return true }
