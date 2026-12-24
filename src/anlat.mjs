// Etiketler, cisim adları, denklem terimleri ve çözüm yolu.
import { cismi, etkiler, katsayi, cisimDenklemleri, indirge, sub, len } from './motor.mjs'

const AX = ['x', 'y', 'z']
export const sayi = (x, n = 2) => {
  const a = Math.abs(x)
  if (a < 1e-9) return '0'
  const d = a >= 100 ? Math.min(n, 1) : a < .1 ? 4 : a < 10 ? Math.max(n, 3) : n
  const t = x.toLocaleString('tr-TR', { maximumFractionDigits: d })
  return t === '-0' ? '0' : t.replace('-', '−')
}

export function etiket(u) {
  const c = u.con, L = c.label ?? c.id
  if (c.type === 'pin' || c.type === 'fixed' || c.type === 'bearing') return u.comp[0] === 'm' ? `M_${L}${u.comp[1] === 'z' ? '' : u.comp[1]}` : `${L}_${u.comp[1]}`
  if (c.label) return c.label
  if (/^[TFN](_|$)/.test(c.id)) return c.id
  return { cable: 'T_', link: 'F_', roller: 'N_', rope: 'T_', force: '', moment: '' }[c.type] + c.id
}
export const ad = x => x.name ?? { pin: 'mafsalı', roller: 'makarası', fixed: 'ankastre mesnedi', cable: 'kablosu', link: 'çubuğu', rope: 'ipi', bearing: 'yatağı', force: 'kuvveti', moment: 'momenti' }[x.type]?.replace(/^/, x.id + ' ') ?? x.label ?? 'Yük'
export const yukEtiketi = (l, i = 0) => l.label ?? l.id ?? (l.moment !== undefined ? 'M' : 'P') + (i || '')

/** Cisim, grup ya da "*" (tüm düzenek) → cisim kimlikleri */
export const uyeler = (s, k) => k === '*' ? Object.keys(s.bodies) : s.groups?.[k]?.bodies ?? [k]
export const parca = (s, k) => k === '*' || s.groups?.[k] ? uyeler(s, k) : k
export const cisimAdi = (s, k) => k === '*' ? 'Tüm düzenek' : s.groups?.[k]?.label ?? cismi(s, k).label ?? (cismi(s, k).type === 'particle' ? k + ' düğümü' : k)
export function incelenecek(s) {
  if (s.fbd?.length) return s.fbd
  const R = Object.keys(s.bodies).filter(b => cismi(s, b).type === 'rigid')
  return R.length ? R : Object.keys(s.bodies)
}
/** Ekranda seçilebilecek her şey: önce asıl cisimler, sonra gruplar, en sonda bütün düzenek. */
export function secilebilir(s) {
  const b = Object.keys(s.bodies)
  return [...new Set([...incelenecek(s), ...Object.keys(s.groups ?? {}), ...b, ...(b.length > 1 ? ['*'] : [])])]
}

// --- Denklemler ----------------------------------------------------------

export const denklemAdi = (s, eq, nokta) => eq.k === 'F' ? `ΣF_${AX[eq.i]}` : `ΣM_${nokta ?? 'O'}${s.dim === 3 ? ',' + AX[eq.i] : ''}`

/** Cisimdeki terimler: her bilinmeyen ve yük için katsayı. */
export function terimler(s, r, k, eq) {
  const m = new Map()
  let i = 0
  for (const e of etkiler(r, parca(s, k))) {
    if (!m.has(e.key)) m.set(e.key, { key: e.key, known: !!e.known, ad: e.known ? yukEtiketi(e.load, ++i) : etiket(e.u), kat: 0, buyuk: 0, es: [] })
    const t = m.get(e.key)
    t.kat += katsayi(e.t, eq); t.es.push(e)
    t.buyuk = Math.max(t.buyuk, len(e.t.F ?? e.t.M))
  }
  const top = Math.max(1e-9, ...[...m.values()].filter(t => !t.known).map(t => Math.abs(t.kat)))
  const topK = Math.max(1e-9, ...[...m.values()].filter(t => t.known).map(t => t.buyuk))
  for (const t of m.values()) { if (Math.abs(t.kat) < (t.known ? topK : Math.max(1, top)) * 1e-7) t.kat = 0; t.isaret = Math.sign(t.kat) }
  return [...m.values()]
}

/** Doğrulanmış denklemlerden hangi bilinmeyenlerin kesinleştiğini bulur. */
export function bilinenler(r, denklemler) {
  const keys = r.unknowns.map(u => u.key), out = {}
  if (!denklemler.length) return out
  const L = Math.max(1e-9, ...denklemler.flatMap(d => d.filter(t => !t.known).map(t => Math.abs(t.kat))))
  const rows = denklemler.map(d => keys.map(k => (d.find(t => t.key === k && !t.known)?.kat ?? 0) / L))
  const rhs = denklemler.map(d => -d.filter(t => t.known).reduce((a, t) => a + t.kat, 0) / L)
  const q = indirge(rows, rhs, keys.length)
  keys.forEach((k, i) => { if (q.tek[i]) out[k] = q.x[i] })
  return out
}

export function hedefler(s, r) {
  const keys = new Set(r.unknowns.map(u => u.key))
  const g = s.goal ?? r.cevap.flatMap(q => q.refs).flatMap(k => k.endsWith('.mag') ? [...keys].filter(x => x.startsWith(k.slice(0, -3) + 'f')) : [k])
  return [...new Set(g)].filter(k => keys.has(k))
}

export function momentNoktalari(s, r, k) {
  const E = etkiler(r, parca(s, k)), out = []
  for (const [n, p] of Object.entries(r.P)) if (/^\p{Lu}\d?$/u.test(n) && E.some(e => e.t.r && len(sub(e.t.r, p)) < 1e-9)) out.push([n, p])
  return out
}
/** Kuvvetleri tek noktadan geçmeyen "noktasal" cisimlerde (ör. boyacı) moment dengesi kurulamaz. */
export function gecerli(t, r) {
  let a = 0, m = 1e-9
  for (const x of t) { const q = x.kat * (x.known ? 1 : r.scope[x.key]); a += q; m = Math.max(m, Math.abs(q), x.buyuk * 1e-3) }
  return Math.abs(a) < m * 1e-6
}
const tekParcacik = (s, k) => { const p = parca(s, k); return !Array.isArray(p) && cismi(s, p).type === 'particle' }

function adaylar(s, r) {
  const out = [], ks = [...new Set([...incelenecek(s), '*', ...Object.keys(s.groups ?? {}), ...Object.keys(s.bodies)])]
  for (const k of ks) {
    for (const eq of cisimDenklemleri(s, parca(s, k), [0, 0, 0])) if (eq.k === 'F') out.push({ k, eq })
    if (!tekParcacik(s, k)) for (const [n, p] of momentNoktalari(s, r, k)) for (const eq of cisimDenklemleri(s, parca(s, k), p)) if (eq.k === 'M') out.push({ k, eq, nokta: n })
  }
  for (const a of out) a.t = terimler(s, r, a.k, a.eq)
  return out.filter(a => a.t.some(t => !t.known && t.kat) && gecerli(a.t, r))
}

/** Hedefe götüren kısa bir denklem sırası. İpucu ve çözüm buradan gelir. */
export function yol(s, r, bas = []) {
  const A = adaylar(s, r), hedef = hedefler(s, r), sec = []
  let D = bas.slice(), bil = bilinenler(r, D)
  const yeni = a => a.t.filter(t => !t.known && t.kat && !(t.key in bil))
  const bitti = () => hedef.every(k => k in bil)
  for (let i = 0; i < 40 && !bitti(); i++) {
    let c = A.map(a => ({ a, y: yeni(a) })).filter(x => x.y.length)
    if (!c.length) break
    const tek = c.filter(x => x.y.length === 1)
    let add_ = null
    if (tek.length) {
      const h = tek.find(x => hedef.includes(x.y[0].key))
      // Az terimli denklem elle çözmesi en kolay olandır.
      add_ = [(h ?? tek.sort((p, q) => p.a.t.filter(t => t.kat).length - q.a.t.filter(t => t.kat).length)[0]).a]
    } else {
      // Birlikte çözülecek en küçük takım
      c.sort((p, q) => p.y.length - q.y.length)
      c = c.slice(0, 40)
      out: for (let i1 = 0; i1 < c.length; i1++) for (let i2 = i1 + 1; i2 < c.length; i2++) {
        const b2 = bilinenler(r, [...D, c[i1].a.t, c[i2].a.t])
        if (Object.keys(b2).length > Object.keys(bil).length) { add_ = [c[i1].a, c[i2].a]; break out }
      }
      if (!add_) add_ = [c[0].a]
    }
    for (const a of add_) { D.push(a.t); const once = bil; bil = bilinenler(r, D); sec.push({ ...a, bulunan: Object.keys(bil).filter(k => !(k in once)) }) }
  }
  // Hedefe katkısı olmayan adımları at
  for (let i = sec.length - 1; i >= 0; i--) {
    const b = bilinenler(r, [...bas, ...sec.filter((_, j) => j !== i).map(a => a.t)])
    if (hedef.every(k => k in b)) sec.splice(i, 1)
  }
  let b = bilinenler(r, bas)
  sec.forEach((a, i) => { const n = bilinenler(r, [...bas, ...sec.slice(0, i + 1).map(x => x.t)]); a.bulunan = Object.keys(n).filter(k => !(k in b)); b = n })
  return { adim: sec, tamam: hedef.every(k => k in b), hedef }
}

/** Denklemin okunur hâli: parçalar dizisi. Bilinen yükler sayı, bilinmeyenler sembol olarak yazılır. */
export function yazi(t, bil = {}) {
  const p = []
  let K = 0
  for (const x of t) {
    if (!x.kat) continue
    if (x.known) { K += x.kat; continue }
    const a = Math.abs(x.kat), one = Math.abs(a - 1) < 1e-9
    p.push(`${x.kat < 0 ? '− ' : p.length ? '+ ' : ''}${one ? '' : sayi(a, 3) + '·'}${x.ad}${x.key in bil ? ` (${sayi(bil[x.key])})` : ''}`)
  }
  if (Math.abs(K) > 1e-9) p.push(`${K < 0 ? '− ' : p.length ? '+ ' : ''}${sayi(Math.abs(K))}`)
  return p.join(' ') + ' = 0'
}
