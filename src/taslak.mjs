// Yarım sahne: Claude soruyu yazarken gelen bölümlerden çizilebilenleri ayıklar. Kuvvet hesaplamaz.
import { hesapla } from './ifade.mjs'
import { denetle, kur, kapsam, varsayilan, cismi, len } from './motor.mjs'
import { parcalariAc } from './hafiza.mjs'
import { ad, cisimAdi, yukEtiketi } from './anlat.mjs'

const dizi = x => Array.isArray(x) ? x : []
const dener = f => { try { return f() } catch { return undefined } }

/**
 * Dönen: { s, r, ogeler } ya da henüz çizilecek bir şey yoksa null.
 * ogeler, kurulum sırasıyla: { k: anahtar, ad?: listede görünecek ad, tur }
 */
export function taslak(ham) {
  const dim = ham.dim === 3 ? 3 : 2, up = ['x', 'y', 'z'].includes(ham.up) ? ham.up : undefined
  const vals = dener(() => varsayilan(ham)) ?? {}
  for (const [k, p] of Object.entries(ham.solve?.params ?? {})) vals[k] = dener(() => hesapla(p.guess ?? p, vals)) ?? 1
  const bos = { dim, up, units: ham.units, points: {}, bodies: {}, connections: [], loads: [] }
  const tamam = q => { const r = kur(q, vals), sayi = x => { if (!x.every(Number.isFinite)) throw Error('sayı değil') }; Object.values(r.P).forEach(sayi); for (const u of [...r.unknowns, ...r.knowns]) for (const t of u.parts) for (const v of [t.r, t.F, t.M]) if (v) sayi(v); return r }
  for (const [k, p] of Object.entries(ham.points ?? {})) if (Array.isArray(p) && dener(() => tamam({ ...bos, points: { [k]: p } }))) bos.points[k] = p
  if (!Object.keys(bos.points).length) return null
  const P = tamam(bos).P, sc = kapsam(bos, { sc: { g: 9.81, ...vals }, P, unknowns: [] })
  const sayi = x => { if (!Number.isFinite(hesapla(x, sc))) throw Error('sayı değil') }
  const nokta = p => { if (typeof p === 'string') { if (!Object.hasOwn(P, p)) throw Error('nokta yok') } else p.forEach(sayi) }
  const sekil = q => { for (const a of ['bar', 'cyl', 'tube', 'cone', 'plate']) if (q[a]) { if (q[a].length < (a === 'plate' ? 3 : 2)) throw Error('eksik'); q[a].forEach(nokta) } for (const a of ['ball', 'disk', 'box', 'axis']) if (q[a]) nokta(q[a]); for (const a of ['r', 'w', 'turn']) if (q[a] !== undefined) sayi(q[a]); if (q.box) q.size.forEach(sayi); return true }
  // Her öğe tek tek denenir: biri eksikse yalnız o bekler, ötekiler çizilir
  const ac = q => (dener(() => parcalariAc({ dim, up, parts: ham.parts, scenery: [q] }).scenery) ?? []).filter(e => dener(() => sekil(e)))
  const s = { ...bos, taslak: true, scenery: dizi(ham.scenery).flatMap(ac) }, ogeler = Object.keys(P).length ? [{ k: 'n' }] : []
  if (s.scenery.length) ogeler.push({ k: 'z' })
  for (const [k, b] of Object.entries(ham.bodies ?? {})) {
    const c = dener(() => cismi(ham, k)); if (!['rigid', 'particle'].includes(c?.type)) continue
    const sh = dizi(c.shape).flatMap(ac)
    s.bodies[k] = { ...c, shape: sh }
    ogeler.push({ k: 'b:' + k, tur: 'cisim', ad: c.type === 'particle' ? null : cisimAdi(ham, k), cisim: k, n: 1 }, ...sh.slice(1).map((_, i) => ({ k: 'b:' + k, cisim: k, n: i + 2 })))
  }
  for (const c of dizi(ham.connections)) if (dener(() => denetle({ ...s, connections: [c], loads: [] }) && tamam({ ...s, connections: [c], loads: [] }))) { s.connections.push(c); ogeler.push({ k: 'c:' + c.id, tur: ['link', 'cable', 'rope'].includes(c.type) ? 'cekme' : 'tepki', ad: ad(c) }) }
  dizi(ham.loads).forEach((l, i) => { const id = l?.id ?? 'yuk' + (i + 1), q = { ...l, id }; if (dener(() => Object.hasOwn(s.bodies, l.body) && tamam({ ...s, connections: [], loads: [q] }))) { s.loads.push(q); ogeler.push({ k: 'l:' + id, tur: 'yuk', ad: l.name ?? yukEtiketi(q) }) } })
  s.dims = dizi(ham.dims).filter(d => dener(() => { nokta(d.from); nokta(d.to); dizi(d.offset).forEach(sayi); return true }))
  s.angles = dizi(ham.angles).filter(d => dener(() => { nokta(d.at); nokta(d.from); nokta(d.to); return true }))
  if (s.dims.length + s.angles.length) ogeler.push({ k: 'o' })
  s.labels = dizi(ham.labels).length ? ham.labels.filter(n => Object.hasOwn(P, n)) : Object.keys(P).filter(n => /^\p{Lu}'?$/u.test(n))
  const r = tamam(s); r.unknowns.forEach(u => { u.value = 0 }); r.vals = vals; r.scope = sc; r.cevap = []; r.uyari = []
  return { s, r, ogeler }
}

/** Yalnız şimdiye kadar yerine konmuş öğeler. */
export function buKadar({ s, r }, ogeler) {
  const K = new Set(ogeler.map(o => o.k)), n = {}
  for (const o of ogeler) if (o.cisim) n[o.cisim] = o.n
  const q = { ...s, scenery: K.has('z') ? s.scenery : [], dims: K.has('o') ? s.dims : [], angles: K.has('o') ? s.angles : [],
    bodies: Object.fromEntries(Object.entries(s.bodies).filter(([k]) => k in n).map(([k, b]) => [k, { ...b, shape: b.shape.slice(0, n[k]) }])),
    connections: s.connections.filter(c => K.has('c:' + c.id)), loads: s.loads.filter(l => K.has('l:' + l.id)) }
  return { s: q, r: { ...r, unknowns: r.unknowns.filter(u => K.has('c:' + u.con.id)), knowns: r.knowns.filter(l => K.has('l:' + l.id)) } }
}

/** Taslakta yük oklarının boyu için en büyük kuvvet. */
export const enBuyuk = r => Math.max(1e-9, ...r.knowns.filter(l => !l.spread).map(l => l.parts[0].F ? len(l.parts[0].F) : 0))
