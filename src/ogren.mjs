// Öğretme mantığı: etiketler, serbest cisim denetimi, denklem terimleri, ipucu ve çözüm yolu.
import { cismi, etkiler, katsayi, cisimDenklemleri, indirge, dot, add, sub, mul, cross, len } from './motor.mjs'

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
  return (R.length ? R : Object.keys(s.bodies)).slice(0, 4)
}

// --- Serbest cisim -------------------------------------------------------

export const TUR = { yok: 'Etkimez', dik: 'Yüzeye dik kuvvet', eksen: 'Boyunca çekme/itme', bilesen: 'x, y, z kuvvetleri', ankastre: 'Kuvvetler + moment', yatak: 'Eksene dik kuvvetler', yuk: 'Etkir' }
const DOGRU = { pin: 'bilesen', roller: 'dik', link: 'eksen', cable: 'eksen', rope: 'eksen', fixed: 'ankastre', bearing: 'yatak', force: 'yuk', moment: 'yuk' }

/** Öğrencinin karar vereceği satırlar: cisme etkiyenler ve birkaç etkimeyen. */
export function satirlar(s, r, k) {
  const E = etkiler(r, parca(s, k)), seen = new Map()
  for (const e of E) { const id = e.known ? e.key : e.con.id; if (!seen.has(id)) seen.set(id, []); seen.get(id).push(e) }
  const all = [...s.connections.map(c => ({ id: c.id, con: c })), ...r.knowns.map(l => ({ id: l.id, load: l.load }))]
  const rows = all.map(x => ({ ...x, ad: ad(x.con ?? x.load), et: seen.get(x.id) ?? [], dogru: seen.has(x.id) ? (x.con ? DOGRU[x.con.type] : 'yuk') : 'yok', yuk: !x.con || x.con.type === 'force' || x.con.type === 'moment' }))
  const var_ = rows.filter(x => x.et.length), yok = rows.filter(x => !x.et.length)
  // Çeldiriciler: önce aynı cisme değmeyen ama yakın olanlar
  return rows.filter(x => var_.includes(x) || yok.slice(0, 3).includes(x))
}
export const secenekler = (s, x) => x.yuk ? ['yok', 'yuk'] : ['yok', 'dik', 'eksen', 'bilesen', ...(s.dim === 3 ? ['yatak'] : []), 'ankastre']

const toplam = es => es.reduce((a, e) => ({ F: e.t.F ? add(a.F, mul(e.t.F, e.value)) : a.F, M: add(a.M, add(e.t.F ? cross(e.t.r, mul(e.t.F, e.value)) : [0, 0, 0], e.t.M ? mul(e.t.M, e.value) : [0, 0, 0])) }), { F: [0, 0, 0], M: [0, 0, 0] })

/** Seçimleri denetler. "kayma": eksik bırakılan etkinin cisimde yarattığı gerçek dengesizlik. */
export function serbestCisimDenetle(s, r, k, secim) {
  const mesaj = [], O = [0, 0, 0]
  let F = O, M = O, olcek = 1e-9
  for (const x of satirlar(s, r, k)) {
    const c = secim[x.id]
    for (const e of x.et) if (e.t.F) olcek = Math.max(olcek, Math.abs(e.value) * len(e.t.F))
    if (c === x.dogru) continue
    const T = toplam(x.et)
    let var_ = O, momVar = false
    const up = s.dim === 3 && (s.up ?? 'z') === 'z' ? [0, 0, 1] : [0, 1, 0]
    if (c === 'bilesen' || c === 'ankastre' || c === 'yatak') { var_ = T.F; momVar = c === 'ankastre' }
    else if (c === 'dik') var_ = mul(up, dot(T.F, up))
    else if (c === 'eksen') var_ = x.con?.type === 'pin' || x.con?.type === 'fixed' ? [0, 0, 0] : T.F
    const eksik = sub(T.F, var_), at = x.et.find(e => e.t.r)?.t.r ?? O
    F = sub(F, eksik)
    M = sub(M, cross(at, eksik))
    if (!momVar) for (const e of x.et) if (e.t.M) M = sub(M, mul(e.t.M, e.value))
    mesaj.push({ id: x.id, metin: neden(s, x, c) })
  }
  const boy = Math.max(1e-9, ...Object.values(r.P).map(p => len(p)))
  const f = len(F) > olcek * 1e-3 ? F : null, m = len(M) > olcek * boy * 1e-3 ? M : null
  return { ok: !mesaj.length, mesaj, kayma: f || m ? { F: f, M: m } : null }
}
function neden(s, x, c) {
  if (c === undefined || c === '') return `${x.ad}: henüz seçmedin.`
  if (x.dogru === 'yok') return `${x.ad} bu cisme dokunmuyor. Yalnız bu parçaya değen etkileri çiz.`
  if (c === 'yok') return x.yuk ? `${x.ad} doğrudan bu cisme etkiyor, unutma.` : `${x.ad} bu cisme değiyor. Onu kaldırdığında yerine bir kuvvet koymalısın.`
  const t = x.con.type
  if (t === 'pin') return c === 'ankastre' ? `${x.ad} dönmeye izin verir, o yüzden moment taşıyamaz.` : `${x.ad} cismin hiçbir yöne kaymasına izin vermez. Yönü baştan bilinmez, bileşenlerle çizilir.`
  if (t === 'roller') return c === 'eksen' ? `${x.ad} bir çubuk değil, yüzeye yaslanan bir temas. Kuvvet yüzeye dik gelir.` : `${x.ad} yüzey boyunca serbestçe kayar. O yönde kuvvet uygulayamaz, moment de taşıyamaz.`
  if (t === 'cable' || t === 'rope') return `${x.ad} yalnız çekebilir, o da kendi doğrultusunda.`
  if (t === 'link') return `${x.ad} iki ucundan mafsallı ve üzerinde yük yok. Kuvvet iki ucu birleştiren doğru boyunca olmak zorunda.`
  if (t === 'fixed') return `${x.ad} hem kaymayı hem dönmeyi engeller. Dönmeyi engelleyen şey moment.`
  if (t === 'bearing') return `${x.ad} mile yalnız eksenine dik yönlerde kuvvet uygular.`
  return `${x.ad}: tekrar düşün.`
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

/** Türkçe ve İngilizce sayı yazımı: 4.905 / 4905 / 4.905,0 / −12,5 N */
export function sayiOku(t) {
  const m = String(t).trim().replace(/[−–]/g, '-').replace(/[^\d.,\-eE+]+.*$/, '')
  if (!/\d/.test(m)) return []
  const vir = m.includes(','), nok = m.includes('.')
  const c = vir && nok ? (m.lastIndexOf(',') > m.lastIndexOf('.') ? [m.replace(/\./g, '').replace(',', '.')] : [m.replace(/,/g, '')]) : vir ? [m.replace(',', '.')] : /^-?\d{1,3}(\.\d{3})+$/.test(m) ? [m, m.replace(/\./g, '')] : [m]
  return c.map(Number).filter(Number.isFinite)
}
