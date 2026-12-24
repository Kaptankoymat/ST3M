// Model hafızası: benzer soruda eski modeli alıp yalnız farkları yazmak için.
//   yeni (3 soru) → bu sürede kullanılırsa sıcak (10 soru) → bu sürede 2 kez daha kullanılırsa kalıcı
// Süresi dolan silinmez, arşive iner; arşivden kullanılan model yeniden sıcak olur.
import HAZIR from './parcalar.mjs'
import { cismi } from './motor.mjs'

export const SURE = { yeni: 3, sicak: 10 }, KALICI = 2, ARSIV = 200
export const bosListe = () => ({ sayac: 0, son: null, aktif: [], arsiv: [] })
const nesne = x => x && typeof x === 'object' && !Array.isArray(x)

/** null siler; connections ve loads "id", ask "name" ile eşleşir. */
function kat(x, y, yol) {
  if (yol === 'params') {
    const o = { ...x }
    for (const [k, v] of Object.entries(y)) {
      if (v === null) { delete o[k]; continue }
      const p = nesne(o[k]) ? { ...o[k], ...(nesne(v) ? v : { value: v }) } : v
      if (nesne(p) && p.min !== undefined) { p.min = Math.min(p.min, p.value); p.max = Math.max(p.max, p.value) }
      o[k] = p
    }
    return o
  }
  if (nesne(x) && nesne(y)) { const o = { ...x }; for (const [k, v] of Object.entries(y)) if (v === null) delete o[k]; else o[k] = kat(x[k], v, yol ? yol + '.' + k : k); return o }
  const an = { connections: 'id', loads: 'id', ask: 'name' }[yol]
  if (an && Array.isArray(x) && Array.isArray(y)) {
    const o = x.map(e => structuredClone(e))
    for (const e of y) { const i = o.findIndex(q => q[an] === e[an]); if (e.sil) { if (i >= 0) o.splice(i, 1) } else if (i >= 0) o[i] = 'type' in e && e.type !== o[i].type || 'force' in e && !('force' in o[i]) || 'w0' in e && !('w0' in o[i]) ? e : { ...o[i], ...e }; else o.push(e) }
    return o
  }
  return structuredClone(y)
}

/** Eski modelin üstüne farkları işler. */
export function birlestir(a, b) {
  // Metinler eski soruya aittir, devralınmaz
  const { question, given, assumptions, image, base, ...kok } = a, { base: _, ...fark } = b
  return kat(kok, fark, '')
}

/** Canlı yazılan bölümleri sırasıyla tek sahnede toplar. */
export function topla(bolumler) {
  let s = {}
  for (const { sira, son, ...b } of [...bolumler].sort((a, b) => a.sira - b.sira)) s = kat(s, b, '')
  return s
}

/** {"part":"motor","at":"G","scale":0.8,"flip":true} → çizim parçaları */
export function parcalariAc(s) {
  if (!JSON.stringify(s).includes('"part"')) return s
  const ac = liste => liste.flatMap(q => {
    if (!q?.part) return [q]
    const P = (Object.hasOwn(s.parts ?? {}, q.part) && s.parts[q.part]) || (Object.hasOwn(HAZIR, q.part) && HAZIR[q.part])
    if (!Array.isArray(P)) throw Error(`"${q.part}" diye bir parça yok.`)
    const at = typeof q.at === 'string' ? ['x', 'y', 'z'].map(e => `${q.at}.${e}`) : [0, 1, 2].map(i => q.at?.[i] ?? 0), k = q.scale ?? 1
    // 3B'de z yukarıdır: parçanın y ekseni z'ye, x ekseni x'e gelir
    const up = s.dim === 3 ? s.up ?? 'z' : 'y', ek = v => ({ x: [v[1], v[2] ?? 0, v[0]], y: [v[0], v[1], v[2] ?? 0], z: [v[0], v[2] ?? 0, v[1]] })[up]
    const nokta = v => { if (!Array.isArray(v)) throw Error(`"${q.part}" parçasında yalnız sayısal koordinat kullan.`); return ek([q.flip ? `-(${v[0]})` : v[0], v[1], v[2]]).map((x, i) => `(${at[i]})+(${x})*(${k})`) }
    return P.map(e => {
      const o = { ...e }
      for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (e[a]) o[a] = e[a].map(nokta)
      for (const a of ['ball', 'disk', 'box']) if (e[a]) o[a] = nokta(e[a])
      for (const a of ['r', 'w']) if (e[a] !== undefined) o[a] = `(${e[a]})*(${k})`
      if (e.size) o.size = ek(e.size).map(x => `(${x})*(${k})`)
      if (e.axis) o.axis = ek(e.axis)
      return o
    })
  })
  const q = { ...s, bodies: Object.fromEntries(Object.entries(s.bodies ?? {}).map(([k, b]) => [k, nesne(b) && b.shape ? { ...b, shape: ac(b.shape) } : b])) }
  if (s.scenery) q.scenery = ac(s.scenery)
  return q
}

export function kullanilanParcalar(s) {
  const o = new Set(), gez = x => { if (Array.isArray(x)) x.forEach(gez); else if (nesne(x)) { if (typeof x.part === 'string') o.add(x.part); Object.values(x).forEach(gez) } }
  gez(s.bodies); gez(s.scenery); return [...o]
}

/** Listede modeli tanıtan tek satır. */
export function ozet(s) {
  const T = { pin: 'mafsal', roller: 'makara/temas', fixed: 'ankastre', bearing: 'yatak', link: 'çubuk', cable: 'kablo', rope: 'ip', force: 'aranan kuvvet', moment: 'aranan moment' }, n = {}
  for (const c of s.connections) { const t = c.spring ? 'yay' : T[c.type]; n[t] = (n[t] ?? 0) + 1 }
  const b = Object.keys(s.bodies), ad = b.map(k => cismi(s, k).label ?? k)
  const yayili = (s.loads ?? []).filter(l => 'w0' in l).length, tek = (s.loads ?? []).length - yayili
  return `${s.dim}B, ${b.length > 4 ? b.length + ' cisim' : ad.join(' + ')}; ${Object.entries(n).map(([t, k]) => k > 1 ? `${k} ${t}` : t).join(', ')}; ${[tek && `${tek} yük`, yayili && `${yayili} yayılı yük`].filter(Boolean).join(', ')}`.slice(0, 160)
}

/**
 * Bir soru işlendiğinde listeyi ilerletir.
 * olay: { id, kullanilan:[kayıt id], yeni:[{id, ad, tur, ozet}] }
 */
export function ilerlet(liste, olay) {
  const L = { ...bosListe(), ...structuredClone(liste ?? {}) }
  // Aynı sahnenin düzeltilip yeniden gönderilmesi yeni soru sayılmaz
  if (L.son === olay.id) { for (const y of olay.yeni) { const e = L.aktif.find(q => q.id === y.id); if (e) Object.assign(e, { ad: y.ad, ozet: y.ozet }); else if (!L.arsiv.some(q => q.id === y.id)) L.aktif.push({ ...y, asama: 'yeni', bitis: L.sayac + SURE.yeni }) } return L }
  L.sayac++; L.son = olay.id
  const n = L.sayac, dus = L.aktif.filter(e => e.asama !== 'kalici' && n > e.bitis)
  L.aktif = L.aktif.filter(e => !dus.includes(e)); L.arsiv.push(...dus.map(({ id, ad, tur, ozet }) => ({ id, ad, tur, ozet })))
  for (const id of new Set([...olay.kullanilan, ...olay.yeni.filter(y => [...L.aktif, ...L.arsiv].some(e => e.id === y.id)).map(y => y.id)])) {
    let e = L.aktif.find(q => q.id === id)
    if (!e) { const i = L.arsiv.findIndex(q => q.id === id); if (i < 0) continue; e = { ...L.arsiv.splice(i, 1)[0], asama: 'yeni' }; L.aktif.push(e) }
    if (e.asama === 'yeni') Object.assign(e, { asama: 'sicak', bitis: n + SURE.sicak, tekrar: 0 })
    else if (e.asama === 'sicak' && ++e.tekrar >= KALICI) { e.asama = 'kalici'; delete e.bitis; delete e.tekrar }
  }
  for (const y of olay.yeni) if (![...L.aktif, ...L.arsiv].some(e => e.id === y.id)) L.aktif.push({ ...y, asama: 'yeni', bitis: n + SURE.yeni })
  const sira = { kalici: 0, sicak: 1, yeni: 2 }; L.aktif.sort((a, b) => sira[a.asama] - sira[b.asama])
  L.arsiv = L.arsiv.slice(-ARSIV)
  return L
}
