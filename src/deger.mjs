// Ekrandaki bir sayının yerine yenisini yazmak: metni okur, ölçüyü ya sürgüyle ya da noktaları kaydırarak değiştirir.
import { hesapla, degiskenler } from './ifade.mjs'
import { G, add, sub, mul, dot, len } from './motor.mjs'

/** "1.471,5", "12.5", "28*g", "300 N" → sayı */
export function sayiOku(metin, birim = '') {
  let t = String(metin).trim().replace(/−/g, '-')
  if (birim && t.toLowerCase().endsWith(birim.toLowerCase())) t = t.slice(0, -birim.length).trim()
  if (t.includes(',')) t = t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(/,/g, '.')
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '')
  let x; try { x = hesapla(t, { g: G }) } catch { /* aşağıda */ }
  if (!t || !Number.isFinite(x)) throw Error('Buraya bir sayı yaz.')
  return x
}
export const yazilacak = x => String(+x.toPrecision(7)).replace('.', ',')

const nokta3 = (p, sc) => [0, 1, 2].map(i => hesapla(p[i] ?? 0, sc))
export const noktalar = (s, vals) => Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, nokta3(p, { g: G, ...vals })]))
const yer = (s, vals) => { const P = noktalar(s, vals), sc = { g: G, ...vals }; for (const k in P) 'xyz'.split('').forEach((a, i) => { sc[k + '.' + a] = P[k][i] }); return p => typeof p === 'string' ? P[p] : nokta3(p, sc) }

export const olcuBoyu = (s, vals, d) => { const y = yer(s, vals); return len(sub(y(d.to), y(d.from))) }
export function aciDegeri(s, vals, o) {
  const y = yer(s, vals), at = y(o.at), yon = x => typeof x === 'string' ? sub(y(x), at) : y(x), a = yon(o.from), b = yon(o.to)
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180 / Math.PI
}
/** Bu büyüklüğü belirleyen parametre. Birden çoksa yalnız değeri birebir aynı olan kabul edilir. null: yok, false: çözümden geliyor. */
export function belirleyen(s, vals, f) {
  const f0 = f(vals), oynar = k => { const h = 1e-4 * Math.max(1, Math.abs(vals[k])); try { return Math.abs(f({ ...vals, [k]: vals[k] + h }) - f0) > 1e-9 } catch { return false } }
  if (Object.keys(s.solve?.params ?? {}).some(oynar)) return false
  const A = Object.keys(s.params ?? {}).filter(oynar), ayni = A.filter(k => Math.abs(vals[k] - f0) < 1e-6 * Math.max(1, f0))
  return ayni.length === 1 ? ayni[0] : A.length === 1 ? A[0] : null
}
/** Parametreyi, büyüklük istenen değere gelene kadar arar. */
export function parametreBul(vals, k, f, hedef) {
  const g = x => f({ ...vals, [k]: x }) - hedef, tol = 1e-9 * Math.max(1, Math.abs(hedef))
  let a = vals[k], fa = g(a), b = a + (Math.abs(a) || 1) * 1e-3, fb = g(b)
  for (let i = 0; i < 60 && Math.abs(fb) > tol && fb !== fa; i++) { const c = b - fb * (b - a) / (fb - fa); a = b; fa = fb; b = c; fb = g(b) }
  if (!(Math.abs(fb) <= tol * 100)) throw Error('Bu ölçü bu değere getirilemiyor.')
  return +b.toPrecision(12)
}
/** Sabit yazılmış ölçü: iki uçtan, ötesinde daha az nokta kalan taraf kaydırılır; ikisinin arası bozulmaz. */
export function kaymaKur(s, vals, d, hedef) {
  const y = yer(s, vals), A = y(d.from), B = y(d.to), L = len(sub(B, A)), u = mul(sub(B, A), 1 / L), P = Object.values(noktalar(s, vals)), e = 1e-9 * Math.max(1, L)
  const ileri = P.filter(p => dot(sub(p, B), u) >= -e).length, geri = P.filter(p => dot(sub(p, A), u) <= e).length
  return ileri <= geri ? { u, esik: dot(B, u), d: mul(u, hedef - L) } : { u: mul(u, -1), esik: -dot(A, u), d: mul(u, L - hedef) }
}
const gecer = (k, p) => dot(p, k.u) >= k.esik - 1e-9 * Math.max(1, Math.abs(k.esik))
export const kaydirNokta = (k, p) => gecer(k, p) ? add(p, k.d) : p

export function kaymaUygula(s, kaymalar, vals) {
  for (const k of kaymalar) {
    const y = yer(s, vals), P = Object.values(noktalar(s, vals)), sayisal = p => Array.isArray(p) && !p.some(x => degiskenler(x).some(q => q.includes('.')))
    const ek = p => { const n = k.d[2] ? 3 : p.length; return Array.from({ length: n }, (_, i) => k.d[i] ? `(${p[i] ?? 0})+(${k.d[i]})` : p[i] ?? 0) }
    const f = p => sayisal(p) && gecer(k, y(p)) ? ek(p) : p
    // Çizim noktası, en yakınındaki adlı noktayla birlikte gider
    const yakin = v => P.reduce((a, q) => len(sub(q, v)) < len(sub(a, v)) - 1e-12 ? q : a), oynar = v => gecer(k, yakin(v)), g = p => sayisal(p) && oynar(y(p)) ? ek(p) : p
    const sekil = q => {
      const o = { ...q }
      for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (q[a]) o[a] = q[a].map(g)
      for (const a of ['ball', 'disk']) if (q[a]) o[a] = g(q[a])
      if (q.box && sayisal(q.box) && !q.turn) {
        const c = y(q.box), z = nokta3(q.size, { g: G, ...vals }), [a, b] = [-1, 1].map(t => { const v = c.map((x, i) => x + t * z[i] / 2); return oynar(v) ? add(v, k.d) : v })
        o.box = c.map((_, i) => (a[i] + b[i]) / 2); o.size = q.size.map((x, i) => Math.abs(b[i] - a[i] - z[i]) < 1e-12 ? x : Math.max(z[i] * .05, b[i] - a[i]))
      } else if (q.box) o.box = g(q.box)
      return o
    }
    const alan = (q, ...ad) => { const o = { ...q }; for (const a of ad) if (Array.isArray(q[a])) o[a] = f(q[a]); return o }
    s = { ...s, points: Object.fromEntries(Object.entries(s.points).map(([n, p]) => [n, f(p)])),
      bodies: Object.fromEntries(Object.entries(s.bodies).map(([n, b]) => [n, b?.shape ? { ...b, shape: b.shape.map(sekil) } : b])),
      connections: s.connections.map(c => { const o = alan(c, 'at', 'from', 'to'); if (c.route) o.route = c.route.map(f); if (c.pulls) o.pulls = c.pulls.map(p => alan(p, 'at', 'toward')); return o }),
      loads: (s.loads ?? []).map(l => alan(l, 'at', 'from', 'to')), scenery: s.scenery?.map(sekil), dims: s.dims?.map(d => alan(d, 'from', 'to')), angles: s.angles?.map(a => alan(a, 'at')), diagrams: s.diagrams?.map(d => alan(d, 'from', 'to')) }
  }
  return s
}
