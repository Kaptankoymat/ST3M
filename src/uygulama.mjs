import { coz, dogrula, denetle, varsayilan, diyagram, etkiler, cismi, add, mul, sub, len, dot, cross } from './motor.mjs'
import { degiskenler, hesapla } from './ifade.mjs'
import * as O from './anlat.mjs'
import { gorunumKur, altYazi } from './gorunum.mjs'
import { eskidenCevir } from './eski.mjs'
import { parcalariAc, topla } from './hafiza.mjs'
import { taslak, buKadar, enBuyuk } from './taslak.mjs'
import * as D from './deger.mjs'
import { iskelet, binerMi, tekNokta } from './iskelet.mjs'
import ORNEK from './ornekler.mjs'

const $ = id => document.getElementById(id)
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : e.setAttribute(k, v === true ? '' : v)
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k)
  return e
}
const y = (tag, text, props) => altYazi(h(tag, props), text)

// Claude'da açılan sayfa tek soruluktur; dosya olarak açılırsa örnekler ve soru ekleme kutusu görünür.
const gomulu = JSON.parse($('gomulu').textContent), tek = !!gomulu || !!globalThis.claude?.use
document.body.classList.toggle('tek', tek)

const kitap = new Map(ORNEK.map(s => [s.id, s]))
let s, cs, r, vals, deg, secili, uyari = null, takili = false, olcekF = 1, olcekW = 1, adimF = 1, diyAcik = false, kesit = null, sis, sc, db, duz
const kuvvet = () => s.units?.force ?? 'N', boy = () => s.units?.length ?? 'm'

// --- Sahne ---------------------------------------------------------------
function hazirla(ham) {
  let q = typeof ham === 'string' ? JSON.parse(ham) : structuredClone(ham)
  if (['spring', 'pair', 'chain', 'beam', 'network'].includes(q.type) && !q.bodies) q = eskidenCevir(q, ORNEK)
  denetle(q); q = parcalariAc(q)
  q.title = String(q.title ?? 'Adsız soru').slice(0, 80)
  q.id = String(q.id ?? q.title).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60)
  const c = coz(q)
  if (c.belirsiz.length) throw Error('Sahne tek çözümlü değil: ' + c.belirsiz.join(', ') + ' belirlenemiyor.')
  if (!dogrula(q, c).ok) throw Error('Bağımsız denge kontrolü tutmadı.')
  return q
}
const yukId = (l, i) => l.id ?? 'yuk' + (i + 1)
/** Öğrencinin çekip değiştirdikleri sahnenin kopyasına işlenir; asıl sahne bozulmaz. */
function uygula() {
  const v = { ...r?.vals, ...vals }, k = D.kaymaUygula(s, deg.kayma, v)
  const q = { ...k, points: { ...k.points, ...deg.nokta }, loads: (k.loads ?? []).map((l, i) => { const id = yukId(l, i); return deg.kuv[id] ? { ...l, force: deg.kuv[id] } : id in deg.mom ? { ...l, moment: deg.mom[id] } : id in deg.oran ? { ...l, w0: `(${l.w0})*(${deg.oran[id]})`, w1: `(${l.w1})*(${deg.oran[id]})` } : l }) }
  const c = coz(q, vals)
  cs = q; r = c; takili = false; uyari = c.uyari[0] ? 'Artık dengede değil. ' + c.uyari[0] : null
}
/** Okların boyu. Çekerken sabit kalır; yazılan değer sığmıyorsa ya da ok görünmeyecek kadar küçüldüyse yenilenir. */
function olcekle(zorla = true) {
  const F = [...r.unknowns.map(u => u.comp[0] === 'm' || u.comp === 'M' ? 0 : Math.abs(u.value)), ...r.knowns.filter(l => !l.spread).map(l => l.parts[0].F ? len(l.parts[0].F) : 0)]
  const enb = Math.max(...F, 1e-9), w = Math.max(1e-9, ...r.knowns.filter(l => l.spread).flatMap(l => [Math.abs(l.spread.a), Math.abs(l.spread.b)])), disi = x => x > 2.3 || x < .3
  if (zorla || disi(enb * olcekF)) { olcekF = 1.45 / enb; const p = 10 ** Math.floor(Math.log10(enb / 50)); adimF = [1, 2, 5, 10].map(x => x * p).find(x => x >= enb / 60) }
  if (zorla || disi(w * olcekW)) olcekW = 1.05 / w
}
function ac(id) {
  const kurulan = !!kur_?.cerceveli; taslakBitir()
  s = kitap.get(id); r = null; sifirla(); kesit = null; diyAcik = false; olcekle()
  secili = O.secilebilir(s)[0]
  $('baslik').textContent = s.title
  liste(); solPanel(); cipler(); sis?.cerceve(cs, r, null, kurulan); cerceveSc(kurulan); ciz(); kaydet()
}
function sifirla() {
  deg = { kuv: {}, nokta: {}, oran: {}, mom: {}, kayma: [] }; vals = varsayilan(s); uygula()
  duz = { olcu: new Set((s.dims ?? []).flatMap((d, i) => D.belirleyen(s, r.vals, v => D.olcuBoyu(s, v, d)) === false ? [] : [i])), aci: new Set((s.angles ?? []).flatMap((o, i) => D.belirleyen(s, r.vals, v => D.aciDegeri(s, v, o)) ? [i] : [])) }
}
function liste() {
  if (tek) return
  const son = [...kitap.values()].filter(q => !ORNEK.includes(q)).reverse(), op = q => h('option', { value: q.id }, q.title)
  $('sahne').replaceChildren(...(son.length ? [h('optgroup', { label: 'Senin soruların' }, son.map(op))] : []), h('optgroup', { label: 'Örnekler' }, ORNEK.map(op)))
  $('sahne').value = s.id
}

// --- Canlı kurulum: Claude yazarken bölümler geldikçe parçalar tek tek yerine oturur ---
let kur_ = tek && !gomulu ? { konan: [], adlar: new Set() } : null, gelen
const tekMetin = q => JSON.stringify(q, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v)
const fizik = q => tekMetin([q.dim, q.up, q.units, q.points, q.bodies, q.connections, q.loads, q.params, q.solve, q.ask])
const beklet = m => { $('durum').textContent = m; $('durum').classList.toggle('suruyor', m.startsWith('Claude')) }
function bekle_() { clearTimeout(bekci); bekci = setTimeout(() => { if (kur_) beklet('Kurulum yarım kaldı. Chat’te devam etmesini isteyebilirsin.') }, 180000) }
let bekci
/** Sahnenin o ana kadar gelen bütün bölümleri. */
function geldi(bolumler, ilk) {
  const metin = tekMetin(bolumler); if (metin === gelen || !bolumler.length) return
  gelen = metin; bekle_()
  const t = topla(bolumler), son = bolumler.some(b => b.son)
  // Sayfa sonradan açıldıysa ya da model zaten açıksa kurulum yeniden oynatılmaz
  if (son && (ilk || !kur_)) try {
    const q = hazirla(t)
    if (!kur_ && fizik(q) === fizik(s)) { const k = secili; s = q; kitap.set(q.id, q); $('baslik').textContent = s.title; uygula(); solPanel(); cipler(); secili = k; ciz() } else ekle(t)
    return
  } catch (e) { console.warn(e.message) }
  kur_ ??= { konan: [], adlar: new Set() }
  Object.assign(kur_, { t, son, q: taslak(t) })
  kurEkrani(); $('baslik').textContent = String(t.title ?? 'Yeni soru').slice(0, 80)
  const bil = [...(t.given ?? []), ...(t.assumptions ?? [])]
  $('bilgi').replaceChildren(...(bil.length ? [h('details', { open: true }, h('summary', {}, 'Soru ve okunan veriler'), h('ul', {}, bil.map(x => h('li', {}, String(x)))))] : []))
  if (kur_.q) { sis?.cerceve(kur_.q.s, kur_.q.r, null, !!kur_.cerceveli); kur_.cerceveli = true }
  clearTimeout(kur_.saat); koy()
}
function kurEkrani() {
  document.body.classList.add('kuruluyor'); for (const k of ['basaal', 'diy', 'alt', 'uyari', 'ipucu']) $(k).hidden = true
  diyAcik = false; $('cipler').replaceChildren(); $('tablo').replaceChildren(); beklet('Claude modeli kuruyor')
}
const ogeId = o => o.k + (o.n ?? '')
function koy() {
  const K = kur_, sirada = K.q?.ogeler.filter(o => !K.konan.includes(ogeId(o))) ?? [], o = sirada[0]
  if (o) K.konan.push(ogeId(o))
  if (K.q) taslakCiz(o)
  if (o?.ad && !K.adlar.has(o.k)) { K.adlar.add(o.k); for (const e of $('adimlar').children) e.className = e.className.replace(' yeni', ''); const e = y('li', o.ad, { class: o.tur + ' yeni' }); $('adimlar').append(e); e.scrollIntoView({ block: 'nearest' }) }
  if (o) { K.saat = setTimeout(koy, K.son ? Math.min(130, 1200 / sirada.length) : Math.min(420, 3000 / sirada.length)); return }
  for (const e of $('adimlar').children) e.className = e.className.replace(' yeni', '')
  if (!K.son) return
  try { ekle(K.t) } catch (e) { console.warn(e.message); if (kur_) beklet('Claude son düzeltmeleri yapıyor') }
}
function taslakCiz(yeni) {
  const q = buKadar(kur_.q, kur_.q.ogeler.filter(o => kur_.konan.includes(ogeId(o)))), eski = [s, cs, r, olcekF, olcekW]
  s = cs = q.s; r = q.r; olcekF = 1.45 / enBuyuk(kur_.q.r); olcekW = 1.05 / Math.max(1e-9, ...kur_.q.r.knowns.filter(l => l.spread).flatMap(l => [Math.abs(l.spread.a), Math.abs(l.spread.b)]))
  try { const c = oklar(Object.keys(s.bodies), true); for (const o of [...c.oklar, ...c.yayili, ...c.momentler]) o.tut = o.kaydir = null; sis?.ciz(cs, r, { ...c, yeni }) } finally { [s, cs, r, olcekF, olcekW] = eski }
}
function taslakBitir() {
  if (!kur_) return
  clearTimeout(kur_.saat); clearTimeout(bekci); kur_ = null; document.body.classList.remove('kuruluyor')
  try { $('ipucu').hidden = !!localStorage.getItem('statik:cekti') } catch { /* yok */ }
}

// --- Oklar ---------------------------------------------------------------
const merkez = b => { const ps = etkiler(r, b).filter(e => e.t.r).map(e => e.t.r); return ps.length ? mul(ps.reduce(add, [0, 0, 0]), 1 / ps.length) : [0, 0, 0] }
const hat = c => ['link', 'cable', 'rope'].includes(c.type)
const momentBirim = () => kuvvet() + '·' + boy()

/** Yük, üzerinde durduğu düz parça boyunca kaydırılabilir mi? */
function kaydirma(l) {
  const p = l.at; if (typeof p !== 'string' || cismi(s, l.body).type !== 'rigid') return null
  if (s.connections.some(c => [c.at, c.from, c.to].includes(p) || c.route?.includes(p) || c.pulls?.some(q => q.at === p || q.toward === p))) return null
  if ((s.loads ?? []).filter(q => q.at === p || q.from === p || q.to === p).length > 1) return null
  const sh = cismi(s, l.body).shape, yol = []
  const ek = ps => { for (let i = 1; i < ps.length; i++) yol.push([ps[i - 1], ps[i]]) }
  if (sh?.length) { for (const q of sh) for (const k in q) if (JSON.stringify(q[k]).includes(`"${p}"`)) return null; for (const q of sh) for (const k of ['bar', 'cyl']) if (q[k]) ek(q[k].map(x => typeof x === 'string' ? r.P[x] : null)) }
  else { const t = etkiler(r, l.body).filter(e => !e.known && e.t.r).map(e => e.t.r); let en = null; for (const a of t) for (const b of t) if (!en || len(sub(a, b)) > len(sub(...en))) en = [a, b]; if (en) yol.push(en) }
  const P = r.P[p], seg = yol.filter(([a, b]) => a && b && len(sub(a, b)) > 1e-9 && len(cross(sub(P, a), sub(b, a))) < 1e-6 * len(sub(b, a)) ** 2 && dot(sub(P, a), sub(P, b)) < 1e-9)
  return seg.length ? { ad: p, seg } : null
}
function oklar(bodies, sistem) {
  const out = [], mom = [], yay = []
  for (const e of etkiler(r, bodies)) {
    if (sistem && !e.known && !['force', 'moment'].includes(e.con.type)) continue
    const par = cismi(s, e.t.body).type === 'particle' && (sistem || tekNokta(r, e.t.body)), ad = e.known ? O.yukEtiketi(e.load) : O.etiket(e.u), key = e.known ? e.key : e.con.id
    const i = e.known ? (cs.loads ?? []).indexOf(e.load) : -1
    if (e.spread) { yay.push({ ...e.spread, ad: `${ad} ${O.sayi(len(e.t.F))} ${kuvvet()}`, key, olcek: olcekW, tut: true }); continue }
    if (e.t.M && !e.t.F) {
      const v = e.known ? len(e.t.M) : e.value * len(e.t.M); if (Math.abs(v) < 1e-9) continue
      mom.push({ p: e.t.r ?? merkez(e.t.body), ax: e.t.M, isaret: Math.sign(v), ad: `${ad} ${O.sayi(Math.abs(v))} ${momentBirim()}`, key, tut: !!e.known, tur: e.known || e.con.type === 'moment' ? 'yuk' : 'tepki' }); continue
    }
    const v = e.known ? 1 : e.value, m = Math.abs(v) * len(e.t.F)
    if (m < 1e-7 / olcekF && !e.known) continue
    const yon = m > 1e-12 ? mul(e.t.F, Math.sign(v)) : sonYon[key] ?? [0, -1, 0]
    const uc = e.known ? !(e.load.hang || par) : hat(e.con) ? v < 0 : !(par && !sistem)
    const ayni = e.known && (e.load.hang || par) ? false : uc
    out.push({ p: e.t.r, F: yon, boy: m * olcekF, ad: `${ad} ${O.sayi(m)} ${kuvvet()}`, key, uc: ayni, tur: e.known || e.con.type === 'force' ? 'yuk' : hat(e.con) ? (v < 0 ? 'basi' : 'cekme') : 'tepki', tut: e.known, asili: !!e.load?.hang, mafsal: !e.known && /^f[xyz]$/.test(e.comp), kaydir: e.known && !e.load.hang ? kaydirma(s.loads[i]) : null })
  }
  // Yük oku, çubuğun ya da kolun üstüne binmeyen yandan gelir. Çekilirken yan değiştirmez.
  const cizili = [bodies].flat().flatMap(b => iskelet(cs, r, b).cizgi).concat(s.connections.filter(c => ['link', 'cable'].includes(c.type) && (sistem || bodies.includes(c.a) && bodies.includes(c.b))).map(c => [c.from, c.to].map(p => typeof p === 'string' ? r.P[p] : [0, 1, 2].map(i => hesapla(p[i] ?? 0, r.scope)))))
  for (const o of out) if (o.tut && !o.asili) { const d = mul(o.F, o.uc ? -1 : 1), k = (sistem ? 's' : 'c') + secili + o.key; if (cekiliyor && k in yanlar) o.uc = yanlar[k]; else if (binerMi(cizili, o.p, d) && !binerMi(cizili, o.p, mul(d, -1))) o.uc = !o.uc; yanlar[k] = o.uc }
  // Serbest cisimde mafsal kuvvetinin oku, sığıyorsa parçanın çizgisinin dışında durur
  if (!sistem) {
    const hat_ = [bodies].flat().flatMap(b => iskelet(cs, r, b).cizgi), dis = o => mul(o.F, o.uc ? -1 : 1), dolu = out.filter(o => !o.mafsal)
    for (const o of out.filter(q => q.mafsal)) {
      const puan = uc => { const d = dis({ ...o, uc }); return (binerMi(hat_, o.p, d) ? 1 : 0) + (dolu.some(q => len(sub(q.p, o.p)) < 1e-9 && dot(dis(q), d) > .95 * len(q.F) * len(d)) ? 2 : 0) }
      if (puan(!o.uc) < puan(o.uc)) o.uc = !o.uc
      o.yan = binerMi(hat_, o.p, dis(o)); dolu.push(o)
    }
    // Aynı noktaya aynı yandan gelen yük, okun ucundan değil kuyruğundan tutunur
    for (const o of out) if (o.tut && !cekiliyor && dolu.some(q => q !== o && len(sub(q.p, o.p)) < 1e-9 && dot(dis(q), dis(o)) > .95 * len(q.F) * len(o.F))) o.uc = !o.uc
  }
  return { oklar: out, momentler: mom, yayili: yay }
}
const sonYon = {}, yanlar = {}
let cekiliyor = false

// --- Çizim ---------------------------------------------------------------
const kume = () => new Set(O.uyeler(s, secili))
function cerceveSc(kalsin) { sc?.cerceve(cs, r, secili === '*' ? null : kume(), kalsin) }
function ciz() {
  const K = kume(), tum = secili === '*', E = etkiler(r, [...K])
  const halka = tum ? [] : E.filter(e => !e.known && e.t.r).map(e => ({ p: e.t.r, key: e.con.id, tur: hat(e.con) ? e.value < 0 ? 'basi' : 'cekme' : 'tepki' }))
  let ks = null
  if (diyAcik && kesit !== null) { const q = s.diagrams[0], n = p => typeof p === 'string' ? r.P[p] : p, a = n(q.from), b = n(q.to), u = mul(sub(b, a), 1 / len(sub(b, a))); ks = { p: add(a, mul(u, kesit)), u } }
  sis?.ciz(cs, r, { secili: tum ? null : K, ...oklar(Object.keys(s.bodies), true), halkalar: halka, kesit: ks, duz })
  sc?.ciz(cs, r, { iso: K, ...oklar([...K], false), duz })
  $('uyari').hidden = !uyari; $('uyari').textContent = uyari ?? ''
  document.body.classList.toggle('bozuk', !!uyari && !takili)
  $('basaal').hidden = !(Object.values(deg).some(x => Object.keys(x).length) || Object.entries(varsayilan(s)).some(([k, v]) => vals[k] !== v))
  surguYaz(); tablo(E)
  if (diyAcik) diyagramCiz()
}

/** Bir yük elle çekildiyse, onu belirleyen sürgünün sayısı artık geçerli değildir. */
const elle = k => (s.loads ?? []).some((l, i) => (yukId(l, i) in deg.kuv || yukId(l, i) in deg.oran || yukId(l, i) in deg.mom) && [...(l.force ?? []), ...[l.moment].flat(), l.w0, l.w1].some(x => degiskenler(x).includes(k))) || Object.keys(deg.nokta).some(n => s.points[n].some(x => degiskenler(x).includes(k)))
function surguYaz() { for (const o of $('bilgi').querySelectorAll('.deger')) { const k = o.dataset.k, e = elle(k); o.textContent = e ? 'elle ayarlandı' : O.sayi(vals[k]) + ' ' + (s.params[k].unit ?? ''); o.className = e ? 'deger elle' : 'deger duz' } }

const NEDEN = { pin: 'Kaydırmaz, dönmeye izin verir', roller: 'Yalnız yüzeye dik iter', cable: 'Yalnız kendi boyunca çeker', rope: 'Yalnız kendi boyunca çeker', link: 'Yalnız kendi boyunca çeker ya da iter', fixed: 'Ne kaydırır ne döndürür', bearing: 'Yalnız eksenine dik tutar', force: 'Aranan kuvvet', moment: 'Aranan moment' }
/** Bileşenin işareti ekrandaki parçaya göredir: karşı parçada ok ters döner, listede de işaret döner. */
const isaretli = x => /^[fm][xyz]$/.test(x.comp) ? x.value * (x.t.F ?? x.t.M).reduce((a, b) => a + b, 0) : x.value
/** Serbest cisimdeki her ok neyin yerine geldi? */
function tablo(E) {
  const g = new Map()
  for (const e of E) { const k = e.known ? e.key : e.con.id; if (!g.has(k)) g.set(k, []); g.get(k).push(e) }
  $('tablo').replaceChildren(...[...g].map(([k, es]) => {
    const e = es[0], c = e.con, bil = new Map(es.map(x => [x.known ? x.key : x.u.key, x]))
    const deger = [...bil.values()].map(x => { const m = !x.t.F, v = x.known ? len(x.t.F ?? x.t.M) : isaretli(x); return [`${x.known ? O.yukEtiketi(x.load) : O.etiket(x.u)} = `, `${O.sayi(v)} ${m ? momentBirim() : kuvvet()}`, x.known] })
    const ek = c?.type === 'link' && Math.abs(e.value) > 1e-9 ? (e.value > 0 ? ', şu an çekiyor' : ', şu an itiyor') : ''
    return h('li', { 'data-key': k, class: e.known ? 'yuk' : c && hat(c) ? e.value < 0 ? 'basi' : 'cekme' : 'tepki', onpointerenter: () => isaretle(k), onpointerleave: () => isaretle(null) }, h('b', {}, e.known ? e.load.name ?? 'Yük' : O.ad(c)), h('span', {}, deger.map(([a, b, bilinen], i) => [i ? ', ' : '', y('span', a), bilinen ? h('button', { type: 'button', class: 'duz', title: 'Değeri değiştir', onclick: ev => duzenle({ tip: 'yuk', id: k }, ev.currentTarget) }, b) : b])), h('small', {}, e.known ? e.spread ? 'Verilen yayılı yük, oklar bileşkesi kadar eder' : 'Verilen yük' : NEDEN[c.type] + ek))
  }))
}
function isaretle(k) { sis?.isaretle(k); sc?.isaretle(k); for (const e of $('tablo').children) e.classList.toggle('par', !!k && e.dataset.key === k) }

function cipler() {
  const S = O.secilebilir(s)
  $('cipler').replaceChildren(...S.map(k => h('button', { type: 'button', 'aria-pressed': String(k === secili), onclick: () => sec(k) }, O.cisimAdi(s, k))))
  $('cipler').hidden = S.length < 2
}
function sec(k) { if (k === secili || kur_) return; secili = k; cipler(); cerceveSc(); sc?.ortala(on()); ciz(); $('cipler').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); kaydet() }

// --- Sol alt: soru ve ölçüler --------------------------------------------
function solPanel() {
  const img = typeof s.image === 'string' && /^(data:image\/(png|jpeg|webp|gif);|\/_blob\/)/.test(s.image) ? h('img', { src: s.image, alt: 'Sorunun fotoğrafı' }) : null
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && (p.min !== undefined || p.label)), bil = [...(s.given ?? []), ...(s.assumptions ?? [])]
  $('bilgi').replaceChildren(...[
    ps.length > 0 && h('div', { class: 'surguler' }, ps.map(([k, p]) => {
            return h('div', { class: 'surgu' }, h('label', { for: 'p-' + k }, p.label ?? k), h('button', { type: 'button', class: 'deger duz', 'data-k': k, title: 'Değeri değiştir', onclick: e => duzenle({ tip: 'param', id: k }, e.currentTarget) }), p.min !== undefined && h('input', { id: 'p-' + k, type: 'range', min: Math.min(p.min, vals[k]), max: Math.max(p.max, vals[k]), step: p.step ?? 'any', value: vals[k], oninput: e => {
        const once = vals[k]; vals[k] = +e.target.value
        // Sürgü, bağlı olduğu yükü elle çekilmiş hâlinden geri alır
        geriAl(k)
        try { uygula() } catch (err) { vals[k] = once; takili = true; uyari = err.message }
        ciz(); kaydet()
      } }))
    })),
    (s.question || img || bil.length) && h('details', { open: tek }, h('summary', {}, 'Soru ve okunan veriler'), s.question && h('p', {}, s.question), img, bil.length > 0 && h('ul', {}, bil.map(t => h('li', {}, t)))),
  ].filter(Boolean))
  $('diy').hidden = !s.diagrams?.length; $('diy').setAttribute('aria-pressed', String(diyAcik)); $('alt').hidden = !diyAcik
}

// --- Sayının üstüne yazma -------------------------------------------------
function geriAl(k) {
  ;(s.loads ?? []).forEach((l, i) => { if ([...(l.force ?? []), ...[l.moment].flat(), l.w0, l.w1].some(x => degiskenler(x).includes(k))) for (const a of ['kuv', 'oran', 'mom']) delete deg[a][yukId(l, i)] })
  for (const n in deg.nokta) if (s.points[n].some(x => degiskenler(x).includes(k))) delete deg.nokta[n]
}
/** Tıklanan sayının adı, değeri, birimi ve yeni değeri nasıl alacağı. */
function hedef({ tip, id }) {
  if (tip === 'param') return { ad: s.params[id].label ?? id, birim: s.params[id].unit ?? '', deger: vals[id], yaz: v => { vals[id] = v; geriAl(id) } }
  if (tip === 'olcu' || tip === 'aci') {
    const aci = tip === 'aci', o = cs[aci ? 'angles' : 'dims'][id], f = v => aci ? D.aciDegeri(cs, v, o) : D.olcuBoyu(cs, v, o)
    return { ad: aci ? 'Açı' : 'Ölçü', birim: aci ? '°' : boy(), deger: f(r.vals), yaz: v => {
      if (v <= 0 || aci && v >= 180) throw Error(aci ? '0 ile 180 arasında bir açı yaz.' : 'Sıfırdan büyük bir ölçü yaz.')
      const k = D.belirleyen(s, r.vals, f)
      if (k) { vals[k] = D.parametreBul(r.vals, k, f, v); return geriAl(k) }
      const q = D.kaymaKur(cs, r.vals, o, v); deg.kayma.push(q); for (const n in deg.nokta) deg.nokta[n] = D.kaydirNokta(q, deg.nokta[n])
    } }
  }
  const e = r.knowns.find(q => q.id === id), l = e.load, t = e.parts[0], i = cs.loads.indexOf(l), asil = s.loads[i], M = !t.F, F = t.F ?? t.M, m = len(F), ad = l.name ?? O.yukEtiketi(l)
  const bagli = [...(asil.force ?? []), ...[asil.moment].flat()].flatMap(degiskenler).find(k => k in vals && Math.abs(vals[k] - m) < 1e-9 * Math.max(1, m))
  return { ad: e.spread ? ad + ', bileşke' : ad, birim: M ? momentBirim() : kuvvet(), deger: m, yaz: v => {
    if (bagli && v >= 0) { vals[bagli] = v; return geriAl(bagli) }
    if (e.spread) { if (v <= 0) throw Error('Sıfırdan büyük bir değer yaz.'); deg.oran[id] = (deg.oran[id] ?? 1) * v / m; return }
    const yon = m > 1e-12 ? mul(F, 1 / m) : sonYon[id] ?? (M ? [0, 0, 1] : [0, -1, 0]); if (v) sonYon[id] = yon
    if (M) deg.mom[id] = s.dim === 2 ? yon[2] * v : mul(yon, v); else deg.kuv[id] = mul(yon, v)
  } }
}
let acikDeger = null
function duzenle(ne, el) {
  if (kur_ || !r) return
  const q = hedef(ne), b = el.getBoundingClientRect(), k = $('degistir'), g = $('yeni')
  acikDeger = { q, ilk: D.yazilacak(q.deger) }
  altYazi($('neyi'), ''); $('neyi').textContent = q.ad; $('birim').textContent = q.birim; $('olmadi').textContent = ''; g.value = acikDeger.ilk
  k.hidden = false; k.style.left = Math.max(8, Math.min(innerWidth - k.offsetWidth - 8, b.left + b.width / 2 - k.offsetWidth / 2)) + 'px'; k.style.top = Math.max(8, Math.min(innerHeight - k.offsetHeight - 8, b.top - 10)) + 'px'
  g.focus(); g.select()
}
function degistirKapat() { acikDeger = null; $('degistir').hidden = true }
function degistirBitir(sessiz) {
  if (!acikDeger) return
  const { q, ilk } = acikDeger, metin = $('yeni').value; if (metin.trim() === ilk) return degistirKapat()
  const yedek = [structuredClone(deg), { ...vals }]
  try { q.yaz(D.sayiOku(metin, q.birim)); uygula() } catch (e) { [deg, vals] = yedek; uygula(); if (sessiz) return degistirKapat(); $('olmadi').textContent = e.message; $('yeni').select(); return }
  degistirKapat(); ipucuBitti(); olcekle(false); solPanel(); sis?.cerceve(cs, r, null, true); cerceveSc(true); ciz(); kaydet()
}

// --- Çekme ---------------------------------------------------------------
const yuvarla = (x, a) => Math.round(x / a) * a
const ipucuBitti = () => { $('ipucu').hidden = true; try { localStorage.setItem('statik:cekti', '1') } catch { /* yok */ } }
const olay = {
  duzenle,
  uzerinde: isaretle, sec: k => kur_ || sec(O.secilebilir(s).find(q => q === k) ?? secili),
  cekBasla: () => { cekiliyor = true; ipucuBitti() },
  cekBitti: () => { cekiliyor = false; ciz(); kaydet() },
  cek(tip, id, a, uz) {
    const yedek = structuredClone(deg)
    if (tip === 'uc') {
      let m = yuvarla(uz / olcekF, adimF), F = a
      if (s.dim === 2 && m > 0) { const t = Math.atan2(a[1], a[0]) * 180 / Math.PI, b = Math.abs(t - yuvarla(t, 90)) < 7 ? yuvarla(t, 90) : yuvarla(t, 5); F = [Math.cos(b * Math.PI / 180), Math.sin(b * Math.PI / 180), 0].map(x => Math.abs(x) < 1e-12 ? 0 : x) }
      if (m > 0) sonYon[id] = F
      deg.kuv[id] = mul(F, m)
    } else if (tip === 'nokta') {
      const l = s.loads.find(q => q.at === id), seg = kaydirma(l)?.seg ?? [], g = seg[0] && Math.max(...seg.map(q => len(sub(...q)))) / 40
      let p = a
      if (seg[0]) { const [A, B] = seg.reduce((x, q) => { const f = ([u, v]) => len(cross(sub(a, u), sub(v, u))) / len(sub(v, u)); return f(q) < f(x) ? q : x }), u = mul(sub(B, A), 1 / len(sub(B, A))), st = [1, 2, 5, 10].map(x => x * 10 ** Math.floor(Math.log10(g))).find(x => x >= g); p = add(A, mul(u, Math.min(len(sub(B, A)), Math.max(0, yuvarla(dot(sub(a, A), u), st))))) }
      deg.nokta[id] = p
    } else {
      const l = r.knowns.find(q => q.id === id).spread, sim = Math.max(Math.abs(l.a), Math.abs(l.b)), ilk = sim / (deg.oran[id] ?? 1), g = ilk / 20, st = [1, 2, 5, 10].map(x => x * 10 ** Math.floor(Math.log10(g))).find(x => x >= g)
      deg.oran[id] = Math.max(.02, yuvarla(Math.max(0, a) / olcekW, st) / ilk)
    }
    try { uygula() } catch { deg = yedek; takili = true; uyari = 'Bu yönde denge kurulamıyor. Ok son dengeli hâlinde kaldı.' }
    ciz()
  },
}

// --- N, V, M diyagramı ---------------------------------------------------
function diyagramCiz() {
  let q; try { q = diyagram(cs, r, s.diagrams[0]) } catch (e) { $('alt').textContent = e.message; return }
  const el = $('alt'), W = Math.max(280, el.clientWidth - 32), ser = [['V', 'Kesme', kuvvet()], ['M', 'Moment', momentBirim()]]
  const top_ = Math.max(1e-9, ...q.pts.map(p => Math.max(Math.abs(p.V), Math.abs(p.M))))
  if (q.pts.some(p => Math.abs(p.N) > top_ * 1e-6)) ser.unshift(['N', 'Normal', kuvvet()])
  const ns = 'http://www.w3.org/2000/svg', sv = (t, a, x) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (x !== undefined) e.textContent = x; return e }
  const H = 74, L = 8, X = x => L + x / q.L * (W - 2 * L), root = sv('svg', { width: W, height: H * ser.length + 4, role: 'img', 'aria-label': 'Kesme ve moment diyagramı' })
  const c = kesit === null ? null : q.at(Math.min(q.L, Math.max(0, kesit)))
  ser.forEach(([k, ad, br], i) => {
    const m = Math.max(1e-9, ...q.pts.map(p => Math.abs(p[k]))), lo = Math.min(0, ...q.pts.map(p => p[k])), hi = Math.max(0, ...q.pts.map(p => p[k])), sp = Math.max(hi - lo, m * .2, 1e-9), y0 = i * H + 20, Y = v => y0 + (hi - v) / sp * (H - 28)
    const e = q.pts.reduce((a, b) => Math.abs(b[k]) > Math.abs(a[k]) + 1e-9 ? b : a)
    root.append(sv('path', { class: 'd' + k, d: `M${X(0)} ${Y(0)}` + q.pts.map(p => `L${X(p.x).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('') + `L${X(q.L)} ${Y(0)}Z` }), sv('line', { x1: X(0), x2: X(q.L), y1: Y(0), y2: Y(0), class: 'eks' }), sv('text', { x: L, y: i * H + 13 }, c ? `${ad} ${k} = ${O.sayi(c[k])} ${br}` : `${ad}, en büyük ${O.sayi(e[k])} ${br} (x = ${O.sayi(e.x)} ${boy()})`))
  })
  if (c) root.append(sv('line', { x1: X(c.x), x2: X(c.x), y1: 0, y2: H * ser.length, class: 'kes' }))
  const sl = $('kesit') ?? h('input', { id: 'kesit', type: 'range', min: 0, step: 'any', 'aria-label': 'Kesit yeri', oninput: e => { kesit = +e.target.value; ciz() } })
  sl.max = q.L; if (kesit === null) sl.value = q.L / 2
  const yaz = c ? `Kesit: x = ${O.sayi(c.x)} ${boy()}` : 'Kaydırıp kirişi istediğin yerden kes.'
  if (el.contains(sl)) { el.querySelector('svg').replaceWith(root); el.querySelector('p').textContent = yaz } else el.replaceChildren(root, sl, h('p', {}, yaz))
}

// --- Kayıt ve canlı bağlantı --------------------------------------------
let bekle
function kaydet() {
  if (!db || kur_) return
  clearTimeout(bekle); bekle = setTimeout(() => db.doc('ilerleme/son').set({ baslik: s.title, bakilanCisim: O.cisimAdi(s, secili), degistirdi: !$('basaal').hidden, yukler: r.knowns.map(l => `${l.load.name ?? l.id}: ${O.sayi(len(l.parts[0].F ?? l.parts[0].M))}`), degerler: [...Object.entries(s.params ?? {}).map(([k, p]) => `${p.label ?? k} = ${O.sayi(vals[k])} ${p.unit ?? ''}`.trim()), ...(cs.dims ?? []).map(d => `${[d.from, d.to].map(p => typeof p === 'string' ? p : '·').join('-')} = ${O.sayi(D.olcuBoyu(cs, r.vals, d))} ${boy()}`)], bilinmeyenler: r.unknowns.map(u => `${O.etiket(u)} = ${O.sayi(u.value)}`), uyari }).catch(() => {}), 1200)
}
function ekle(ham, goster = true) {
  const q = hazirla(ham); if (ORNEK.some(o => o.id === q.id)) q.id += '-yeni'
  kitap.delete(q.id); kitap.set(q.id, q)
  if (!tek) try { localStorage.setItem('statik:sahneler', JSON.stringify([...kitap.values()].filter(x => !ORNEK.includes(x)).slice(-30))) } catch { /* yer yok */ }
  if (goster) ac(q.id); return q.id
}
function baglan() {
  if (!globalThis.claude?.use || gomulu) return
  let ilk = true
  const olmadi = () => { if (ilk && kur_) beklet('Model yüklenemedi. Sayfayı yenilemeyi dene.') }
  claude.use('db').then(d => {
    if (!d) return olmadi()
    db = d
    d.collection('sahne').onSnapshot(q => {
      if (ilk && !q.docs.length && q.metadata?.fromCache) return
      const B = q.docs.map(x => ({ ...x.data(), sira: parseFloat(x.id) || 0 })).sort((a, b) => a.sira - b.sira)
      try { geldi(B, ilk) } catch (e) { console.warn(e.message) } ilk = false
    }, olmadi)
  }).catch(olmadi)
}

// --- Düğmeler ------------------------------------------------------------
const on = () => $('onden').getAttribute('aria-pressed') === 'true'
$('sahne').onchange = e => ac(e.target.value)
$('onden').onclick = e => { e.currentTarget.setAttribute('aria-pressed', String(!on())); sis?.ortala(on()); sc?.ortala(on()) }
$('basaal').onclick = () => { sifirla(); olcekle(); solPanel(); sis?.cerceve(cs, r, null, true); cerceveSc(true); ciz(); kaydet() }
$('degistir').onsubmit = e => { e.preventDefault(); degistirBitir() }
$('yeni').onblur = () => degistirBitir(true)
$('yeni').onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); degistirKapat() } }
$('diy').onclick = () => { diyAcik = !diyAcik; if (!diyAcik) kesit = null; solPanel(); ciz() }
$('ekle').onclick = () => { $('hata').textContent = ''; $('kutu').showModal() }
$('kapat').onclick = () => $('kutu').close()
$('kur').onclick = () => { const t = $('json').value; try { ekle(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); $('json').value = ''; $('kutu').close() } catch (e) { $('hata').textContent = e instanceof SyntaxError ? 'Bu geçerli bir sahne metni değil.' : e.message } }
$('dosya').onchange = async e => { const f = e.target.files[0]; if (f) $('json').value = await f.text(); e.target.value = '' }
$('kopyala').onclick = async () => { const q = structuredClone(s); delete q.image; const t = JSON.stringify(q); try { await navigator.clipboard.writeText(t); $('hata').textContent = 'Açık sahne kopyalandı.' } catch { $('json').value = t; $('json').select() } }

sis = gorunumKur($('sis'), { ...olay, dondu: p => sc?.esle(p) })
sc = sis && gorunumKur($('sc'), { ...olay, serbest: true, dondu: p => sis?.esle(p) })
if (!sis) { $('sis').textContent = 'Tarayıcın 3B çizimi desteklemiyor.' }
try { $('ipucu').hidden = !!localStorage.getItem('statik:cekti') } catch { /* yok */ }
if (!tek) try { for (const q of JSON.parse(localStorage.getItem('statik:sahneler') ?? '[]')) try { const v = hazirla(q); kitap.set(v.id, v) } catch { /* eski kayıt */ } } catch { /* kayıt yok */ }
if (kur_) { kurEkrani(); bekle_() } else if (gomulu) try { ekle(gomulu) } catch (e) { kurEkrani(); beklet('Bu sahne açılamadı: ' + e.message) } else ac(ORNEK[0].id)
globalThis.claude?.hot?.snapshot?.(() => s && !kur_ ? { sahne: s, secili, deg, vals } : null)
globalThis.claude?.hot?.ready?.(d => { if (d?.sahne) try { ekle(d.sahne); deg = { ...deg, ...d.deg }; vals = { ...vals, ...d.vals }; uygula(); secili = d.secili; cipler(); solPanel(); cerceveSc(true); ciz() } catch { /* sayfa sahneyi veritabanından yeniden açar */ } })
new ResizeObserver(() => { if (diyAcik) diyagramCiz() }).observe($('alt'))
globalThis.__statik = { sis, sc, durum: () => ({ secili, uyari, kuruluyor: !!kur_, vals, cevap: r && Object.fromEntries(r.unknowns.map(u => [u.key, u.value])) }) }
baglan()
