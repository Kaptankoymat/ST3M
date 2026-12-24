import { coz, dogrula, denetle, varsayilan, duyarlilik, diyagram, etkiler, cisimDenklemleri, cismi, add, mul, sub, len } from './motor.mjs'
import * as O from './ogren.mjs'
import { gorunumKur, altYazi } from './gorunum.mjs'
import { eskidenCevir } from './eski.mjs'
import ORNEK from './ornekler.mjs'

const $ = id => document.getElementById(id)
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : e.setAttribute(k, v === true ? '' : v)
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k)
  return e
}
const y = (tag, text, props) => altYazi(h(tag, props), text)   // alt simgeli yazı
const ADIM = [['tahmin', 'Tahmin'], ['serbest', 'Serbest cisim'], ['denklem', 'Denklem'], ['kesfet', 'Keşfet'], ['coz', 'Kendin çöz']]
const YON = ['artar', 'değişmez', 'azalır']

const kitap = new Map(ORNEK.map(s => [s.id, s]))
let s, r, vals, adim, D, view, db, kesit = null, yeni = null, hata = null
const birim = q => q.unit ?? (/\.m[xyz]$/.test(q.refs?.[0] ?? '') || q.comp?.[0] === 'm' && q.comp !== 'mag' ? kuvvet() + '·' + boy() : kuvvet())
const kuvvet = () => s.units?.force ?? 'N', boy = () => s.units?.length ?? 'm'
const parcalar = () => O.incelenecek(s)

// --- Kayıt ---------------------------------------------------------------
const bos = () => ({ tahmin: {}, serbest: {}, serbestTamam: [], denklem: [], coz: {}, takildi: [] })
function oku(id) { try { return { ...bos(), ...JSON.parse(localStorage.getItem('statik:' + id) ?? '{}') } } catch { return bos() } }
let bekle
function kaydet() {
  try { localStorage.setItem('statik:' + s.id, JSON.stringify(D)) } catch { /* kayıt kapalı olabilir */ }
  clearTimeout(bekle); bekle = setTimeout(gonder, 900)
}
function gonder() {
  if (!db) return
  const ozet = {
    baslik: s.title, zaman: new Date().toISOString(),
    tahmin: (s.predict ?? []).map((p, i) => ({ soru: p.text, cevap: D.tahmin[i] ?? null, dogru: tahminDogru(p) })),
    serbestCisim: parcalar().map(k => ({ cisim: O.cisimAdi(s, k), tamam: D.serbestTamam.includes(k) })),
    denklemler: D.denklem.map(d => O.cisimAdi(s, d.k) + ': ' + O.denklemAdi(s, d.eq, d.nokta)),
    kendinCoz: D.coz.sonuc ?? null, takildigiYerler: D.takildi.slice(-20),
  }
  db.doc('ilerleme/' + s.id).set(JSON.parse(JSON.stringify(ozet))).catch(() => {})
}
const takil = t => { if (D.takildi.at(-1) !== t) D.takildi.push(t) }
const _td = new Map()
function tahminDogru(p) { const k = s.id + p.param + p.ask; if (!_td.has(k)) try { _td.set(k, duyarlilik(s, p.param, p.ask)) } catch { _td.set(k, null) } return _td.get(k) }

// --- Sahne açma ----------------------------------------------------------
function hazirla(ham) {
  let q = typeof ham === 'string' ? JSON.parse(ham) : structuredClone(ham)
  if (['spring', 'pair', 'chain', 'beam', 'network'].includes(q.type) && !q.bodies) q = eskidenCevir(q, ORNEK)
  denetle(q)
  q.title = String(q.title ?? 'Adsız soru').slice(0, 80)
  q.id = String(q.id ?? q.title).toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60)
  const c = coz(q)
  if (c.belirsiz.length) throw Error('Sahne tek çözümlü değil: ' + c.belirsiz.join(', ') + ' belirlenemiyor.')
  if (!dogrula(q, c).ok) throw Error('Bağımsız denge kontrolü tutmadı.')
  return q
}
function ac(id, a = 'tahmin') {
  s = kitap.get(id); vals = varsayilan(s); r = coz(s, vals); D = oku(s.id); kesit = null; yeni = null; hata = null; eqSec = null; _td.clear()
  liste(); $('baslik').textContent = s.title; document.title = 'Statik Atölyesi'
  gec(a)
}
function liste() {
  const sel = $('sahne'), son = [...kitap.values()].filter(q => !ORNEK.includes(q)).reverse()
  const op = q => h('option', { value: q.id }, q.title)
  sel.replaceChildren(...(son.length ? [h('optgroup', { label: 'Senin soruların' }, son.map(op))] : []), h('optgroup', { label: 'Örnekler' }, ORNEK.map(op)))
  sel.value = s.id
}
function gec(a) {
  adim = a
  if (a !== 'kesfet' && a !== 'coz') { vals = varsayilan(s); r = coz(s, vals); hata = null }
  if (a === 'coz') varyant()
  secili = parcalar().includes(secili) ? secili : parcalar()[0]
  ciz()
  $('panel').scrollTop = 0
}

// --- Sahneye çizilecek oklar --------------------------------------------
function oklar(k, sec) {
  // k: cisim/grup/"*" ya da null (bütün düzenek, yalnız dış etkiler)
  const E = etkiler(r, k === null ? Object.keys(s.bodies) : O.parca(s, k)), out = [], mom = [], yay = []
  const f = sec ?? (() => true)
  E.forEach((e, i) => {
    const m = f(e); if (!m) return
    const parcacik = cismi(s, e.t.body).type === 'particle', ad = e.known ? O.yukEtiketi(e.load, i) : O.etiket(e.u)
    const tek = m === 'esit' || m === 'gizli', deger = m === 'deger' ? ' ' + O.sayi(e.known ? len(e.t.F ?? e.t.M) : Math.abs(e.value)) : ''
    if (e.spread) return yay.push({ ...e.spread, ad: ad + deger })
    if (e.t.M && !e.t.F) {
      const v = e.known ? 1 : tek ? 1 : Math.sign(e.value); if (!v) return
      return mom.push({ p: e.t.r ?? merkez(e.t.body), ax: e.t.M, isaret: v, ad: ad + deger, tur: e.known ? 'yuk' : 'tepki' })
    }
    const v = e.known || tek ? 1 : e.value; if (Math.abs(v) < 1e-9) return
    const hat = !e.known && ['link', 'cable', 'rope'].includes(e.con.type)
    const F = mul(e.t.F, Math.sign(v)), uc = hat ? v < 0 : e.known ? !(e.load.hang || parcacik) : !(parcacik && k !== null)
    out.push({ p: e.t.r, F, buyukluk: tek ? undefined : len(e.t.F) * Math.abs(v), ad: ad + deger, tur: e.known || e.con.type === 'force' ? 'yuk' : hat ? (v < 0 ? 'basi' : 'cekme') : 'tepki', uc })
  })
  return { oklar: out, momentler: mom, yayili: yay }
}
const merkez = b => { const ps = etkiler(r, b).filter(e => e.t.r).map(e => e.t.r); return ps.length ? mul(ps.reduce(add, [0, 0, 0]), 1 / ps.length) : [0, 0, 0] }
const on = () => $('onden').getAttribute('aria-pressed') === 'true'
function sahneCiz() {
  if (!view) return
  let d
  if (adim === 'tahmin' || adim === 'coz') d = oklar(null, e => e.known)
  else if (adim === 'serbest') {
    const sec = D.serbest[secili] ?? {}
    d = { iso: new Set(O.uyeler(s, secili)), ...oklar(secili, e => {
      const c = sec[e.known ? e.key : e.con.id]
      if (e.known) return c === 'yuk' && 'esit'
      if (!c || c === 'yok') return false
      const dogru = O.satirlar(s, r, secili).find(x => x.id === e.con.id).dogru
      if (c === dogru || c === 'ankastre' && e.comp[0] === 'm') return 'esit'
      if (c === 'bilesen' || c === 'ankastre' || c === 'yatak') return e.t.F && 'esit'
      if (c === 'dik') return (e.comp === 'fy' || e.comp === 'T' || e.comp === 'N') && 'esit'
      return e.comp === 'T' || e.comp === 'N' || e.comp === 'fx' ? 'esit' : false
    }) }
  } else if (adim === 'denklem') d = secili === '*' ? oklar('*', () => 'esit') : { iso: new Set(O.uyeler(s, secili)), ...oklar(secili, () => 'esit') }
  else {
    d = { ...oklar(null, () => 'deger'), renkli: true }
    if (kesit !== null && s.diagrams?.[0]) { const q = s.diagrams[0], a = noktasi(q.from), b = noktasi(q.to), u = mul(sub(b, a), 1 / len(sub(b, a))); d.kesit = { p: add(a, mul(u, kesit)), u } }
  }
  view.ciz(s, r, { ...d, on: on() })
  $('stage').classList.toggle('hatali', !!hata)
  $('uyari').hidden = !hata; $('uyari').textContent = hata ?? ''
}
const noktasi = p => typeof p === 'string' ? r.P[p] : p

// --- Panel ---------------------------------------------------------------
let secili = null, eqSec = null, isaret = {}, eqHata = {}, sfMesaj = null, ipucu = ''
const dugme = (t, f, c = '', p = {}) => h('button', { type: 'button', class: c, onclick: f, ...p }, t)
const ileri = (t, a) => dugme(t, () => gec(a), 'ana')
function cipler(ks, sec, f, ad) { return h('div', { class: 'cip' }, ks.map(k => dugme(h('span', {}, y('span', ad(k))), () => f(k), '', { 'aria-pressed': String(k === sec) }))) }

function ciz(sahneyiDe = true) {
  $('duyur').textContent = ''
  $('adimlar').replaceChildren(...ADIM.map(([k, t]) => dugme(t, () => gec(k), tamam(k) ? 'bitti' : '', { 'aria-current': k === adim ? 'step' : undefined })))
  $('panel').replaceChildren(...{ tahmin: pTahmin, serbest: pSerbest, denklem: pDenklem, kesfet: pKesfet, coz: pCoz }[adim]().flat(9).filter(Boolean))
  $('alt').hidden = !(adim === 'kesfet' && s.diagrams?.length); if (!$('alt').hidden) diyagramCiz()
  if (sahneyiDe) sahneCiz()
}
const tamam = k => k === 'tahmin' ? (s.predict?.length ?? 0) > 0 && s.predict.every((_, i) => D.tahmin[i]) : k === 'serbest' ? parcalar().every(p => D.serbestTamam.includes(p)) : k === 'denklem' ? O.hedefler(s, r0()).every(x => x in bil()) : k === 'coz' ? D.coz.sonuc === 'doğru' : !!D.kesfetti
let _r0; const r0 = () => _r0?.s === s ? _r0.r : (_r0 = { s, r: coz(s) }).r
const bil = () => O.bilinenler(r0(), D.denklem.map(d => O.terimler(s, r0(), d.k, d.eq)))

function pTahmin() {
  const img = typeof s.image === 'string' && /^(data:image\/(png|jpeg|webp|gif);|\/_blob\/)/.test(s.image) ? h('img', { src: s.image, alt: 'Sorunun fotoğrafı' }) : null
  const sor = (s.ask ?? []).map(q => q.name)
  return [
    s.question && h('p', { class: 'soru' }, s.question),
    img,
    (s.given?.length || s.assumptions?.length) && h('details', { open: !!img || !ORNEK.includes(kitap.get(s.id)) }, h('summary', {}, 'Soruyu böyle okudum'),
      s.given?.length && h('ul', {}, s.given.map(t => h('li', {}, t))),
      s.assumptions?.length && [h('p', { class: 'kucuk' }, 'Kabuller'), h('ul', {}, s.assumptions.map(t => h('li', {}, t)))],
      h('p', { class: 'kucuk' }, 'Şekille uyuşmayan bir şey varsa chat’e yaz, model düzeltilsin.')),
    s.predict?.length ? [h('h2', {}, 'Hesaptan önce tahmin et'), s.predict.map((p, i) => h('fieldset', {}, y('legend', p.text), h('div', { class: 'uclu' }, YON.map(t => dugme(t[0].toLocaleUpperCase('tr') + t.slice(1), () => { D.tahmin[i] = t; kaydet(); ciz(false) }, '', { 'aria-pressed': String(D.tahmin[i] === t) }))))), h('p', { class: 'kucuk' }, 'Doğru olup olmadığını Keşfet adımında modeli oynatarak göreceksin.')]
      : sor.length > 0 && h('p', {}, 'Aranan: ', sor.map((n, i) => [i ? ', ' : '', y('b', n)])),
    ileri('Serbest cisme geç', 'serbest'),
  ]
}

function pSerbest() {
  const ks = parcalar(), sec = D.serbest[secili] ??= {}, rows = O.satirlar(s, r, secili), bitti = D.serbestTamam.includes(secili)
  const den = cisimDenklemleri(s, O.parca(s, secili), [0, 0, 0]).length, bln = new Set(etkiler(r, O.parca(s, secili)).filter(e => !e.known).map(e => e.key)).size
  const sira = ks[ks.indexOf(secili) + 1]
  return [
    ks.length > 1 && cipler(ks, secili, k => { secili = k; sfMesaj = null; ciz() }, k => O.cisimAdi(s, k)),
    h('h2', {}, O.cisimAdi(s, secili) + ' tek başına'),
    h('p', {}, 'Cismi çevresinden ayır. Ona değen her şeyin yerine, uygulayabileceği kuvveti koy.'),
    rows.map(x => { const m = sfMesaj?.find(q => q.id === x.id); return h('div', { class: 'satir' + (m ? ' yanlis' : bitti ? ' dogru' : '') }, h('label', { for: 'sf-' + x.id }, x.ad), h('select', { id: 'sf-' + x.id, onchange: e => { sec[x.id] = e.target.value; sfMesaj = null; D.serbestTamam = D.serbestTamam.filter(k => k !== secili); kaydet(); ciz() } }, h('option', { value: '' }, 'Seç…'), O.secenekler(s, x).map(c => h('option', { value: c, selected: sec[x.id] === c }, c === 'bilesen' && s.dim === 2 ? 'Yatay + düşey kuvvet' : O.TUR[c]))), m && h('p', {}, m.metin)) }),
    bitti ? [h('p', { class: 'iyi' }, `Serbest cisim doğru. ${den} denklem, ${bln} bilinmeyen var. ` + (bln > den ? 'Bu parça tek başına yetmiyor, başka bir parçayı ya da tüm düzeneği de kullanman gerekecek.' : bln === den ? 'Bu parça tek başına çözülür.' : 'Denklemler bilinmeyenlerden fazla, bazıları kendiliğinden sağlanır.')), sira ? dugme(O.cisimAdi(s, sira) + ' ile devam et', () => { secili = sira; sfMesaj = null; ciz() }, 'ana') : ileri('Denklemlere geç', 'denklem')]
      : dugme('Kontrol et', () => {
        for (const x of rows) sec[x.id] ??= ''
        const q = O.serbestCisimDenetle(s, r, secili, sec); sfMesaj = q.mesaj
        if (q.ok) D.serbestTamam.push(secili); else for (const m of q.mesaj) if (sec[m.id]) takil(`${O.cisimAdi(s, secili)} serbest cismi: ${rows.find(x => x.id === m.id).ad} için "${O.TUR[sec[m.id]]}" seçti`)
        kaydet(); ciz()
        if (q.kayma && Object.values(sec).some(Boolean)) { view?.kay(q.kayma); $('duyur').textContent = 'Bu kuvvetlerle cisim dengede kalmıyor.' }
      }, 'ana'),
  ]
}

function pDenklem() {
  const R = r0(), ks = [...new Set([...parcalar(), ...Object.keys(s.groups ?? {}), ...Object.keys(s.bodies), ...(Object.keys(s.bodies).length > 1 ? ['*'] : [])])]
  const B = bil(), H = O.hedefler(s, R), bitti = H.every(k => k in B), et = k => O.etiket(R.unknowns.find(u => u.key === k))
  const F = cisimDenklemleri(s, O.parca(s, secili), [0, 0, 0]), nok = O.momentNoktalari(s, R, secili), noktasal = !F.some(e => e.k === 'M')
  const eqs = [...F.filter(e => e.k === 'F').map(eq => ({ eq })), ...(noktasal ? [] : nok.flatMap(([n, p]) => cisimDenklemleri(s, O.parca(s, secili), p).filter(e => e.k === 'M').map(eq => ({ eq, nokta: n }))).filter(q => O.gecerli(O.terimler(s, R, secili, q.eq), R)))]
  const ayni = (a, b) => a && b && a.eq.k === b.eq.k && a.eq.i === b.eq.i && a.nokta === b.nokta
  const adi = q => O.denklemAdi(s, q.eq, q.nokta), var_ = q => D.denklem.some(d => d.k === secili && ayni(d, q))
  if (eqSec && !eqs.some(q => ayni(q, eqSec))) eqSec = null
  const T = eqSec && O.terimler(s, R, secili, eqSec.eq), acik = T?.filter(t => !t.known && t.kat && !(t.key in B)).length
  return [
    h('div', { class: 'hedef' }, H.map(k => h('div', { class: k in B ? 'bulundu' : '' }, y('span', et(k)), h('b', {}, k in B ? O.sayi(B[k]) + ' ' + (/\.m/.test(k) ? kuvvet() + '·' + boy() : kuvvet()) : '?')))),
    bitti && [h('p', { class: 'iyi' }, 'Aradığın her şeyi buldun.' + (H.some(k => B[k] < 0) ? ' Eksi çıkan kuvvet, kabul ettiğin yönün tersine etkiyor.' : '')), ileri('Modeli oynat', 'kesfet')],
    ks.length > 1 && [h('h2', {}, 'Hangi parça?'), cipler(ks, secili, k => { secili = k; eqSec = null; ipucu = ''; ciz() }, k => O.cisimAdi(s, k))],
    h('h2', {}, 'Hangi denklem?'),
    h('div', { class: 'cip' }, eqs.map(q => dugme(y('span', adi(q)), () => { eqSec = q; isaret = {}; eqHata = {}; ciz(false) }, var_(q) ? 'bitti' : '', { 'aria-pressed': String(ayni(q, eqSec)) }))),
    eqSec && (var_(eqSec) ? h('p', { class: 'kucuk' }, 'Bu denklemi yazdın, aşağıda duruyor.') : [
      h('p', {}, acik === 0 ? 'Bu denklemde yeni bilinmeyen yok.' : acik === 1 ? 'Güzel seçim: bu denklemde tek yeni bilinmeyen var.' : `Bu denklemde ${acik} yeni bilinmeyen var. Daha azını bırakan bir seçim olabilir mi?`),
      h('p', { class: 'kucuk' }, eqSec.eq.k === 'M' ? (s.dim === 2 ? 'Her kuvvet cismi bu nokta etrafında hangi yöne döndürür? Saat yönünün tersi +.' : 'Her kuvvetin bu eksendeki momenti hangi işarette? Sağ el kuralı.') : 'Her kuvvetin bu eksendeki bileşeni hangi yöne bakıyor?'),
      T.map(t => h('div', { class: 'terim' + (eqHata[t.key] ? ' yanlis' : '') }, y('span', t.ad), h('div', { class: 'uclu' }, [[-1, '−'], [0, '0'], [1, '+']].map(([v, c]) => dugme(c, () => { isaret[t.key] = v; delete eqHata[t.key]; ciz(false) }, '', { 'aria-pressed': String(isaret[t.key] === v), 'aria-label': t.ad + ' ' + (v < 0 ? 'eksi' : v ? 'artı' : 'sıfır') }))), eqHata[t.key] && h('p', {}, eqHata[t.key]))),
      dugme('Denklemi yaz', () => {
        eqHata = {}
        for (const t of T) if (isaret[t.key] !== t.isaret) { eqHata[t.key] = isaret[t.key] === undefined ? 'İşaretini seç.' : isaretNeden(t); if (isaret[t.key] !== undefined) takil(`${O.cisimAdi(s, secili)} ${adi(eqSec)}: ${t.ad} teriminin işaretini karıştırdı`) }
        if (!Object.keys(eqHata).length) { D.denklem.push({ k: secili, eq: eqSec.eq, nokta: eqSec.nokta }); eqSec = null; ipucu = '' }
        kaydet(); ciz(false)
      }, 'ana')]),
    D.denklem.length > 0 && [h('h2', {}, 'Defterin'), h('ol', { class: 'defter' }, D.denklem.map((d, i) => { const t = O.terimler(s, R, d.k, d.eq), once = O.bilinenler(R, D.denklem.slice(0, i).map(x => O.terimler(s, R, x.k, x.eq))), son = O.bilinenler(R, D.denklem.slice(0, i + 1).map(x => O.terimler(s, R, x.k, x.eq))), bul = Object.keys(son).filter(k => !(k in once)); return h('li', {}, h('small', {}, O.cisimAdi(s, d.k), ', ', y('span', O.denklemAdi(s, d.eq, d.nokta))), y('div', O.yazi(t, once)), bul.length > 0 ? y('b', bul.map(k => et(k) + ' = ' + O.sayi(son[k])).join(',  ')) : t.some(q => !q.known && q.kat && !(q.key in son)) && h('small', {}, 'Tek başına yetmiyor, başka bir denklemle birlikte çözülecek.')) })), dugme('Defteri temizle', () => { D.denklem = []; kaydet(); ciz(false) }, 'sade')],
    !bitti && [dugme('İpucu ver', () => { const a = O.yol(s, R, D.denklem.map(d => O.terimler(s, R, d.k, d.eq))).adim[0]; ipucu = a ? `${O.cisimAdi(s, a.k)} için ${O.denklemAdi(s, a.eq, a.nokta)} yaz. ` + (a.bulunan.length === 1 ? `Yalnız ${et(a.bulunan[0])} bilinmeyen kalıyor.` : 'Tek başına yetmez, bir denklemle daha birlikte çözeceksin.') : 'Yazdığın denklemler yeterli.'; takil('Denklem adımında ipucu istedi'); kaydet(); ciz(false) }, 'sade'), ipucu && y('p', ipucu, { class: 'ipucu' })],
    h('p', { class: 'kucuk' }, 'Çubuk ve kablolar çekme, mesnet kuvvetleri okların yönünde kabul edildi. Sonuç eksi çıkarsa yön terstir.'),
  ]
}
function isaretNeden(t) {
  if (!t.kat) return eqSec.eq.k === 'M' ? 'Etki çizgisi bu noktadan geçiyor ya da bu eksene paralel. Kuvvet kolu sıfır.' : 'Bu kuvvetin bu eksende bileşeni yok, ona dik.'
  if (eqSec.eq.k === 'F') return `Okun yönüne bak: bu eksende ${t.kat > 0 ? 'artı' : 'eksi'} yöne bakıyor.`
  return s.dim === 2 ? `Cismi ${eqSec.nokta} noktasından çivilenmiş düşün. Bu kuvvet onu ${t.kat > 0 ? 'saat yönünün tersine' : 'saat yönünde'} döndürür.` : `Sağ el kuralıyla bu eksende ${t.kat > 0 ? 'artı' : 'eksi'} moment verir.`
}

function pKesfet() {
  if (!D.kesfetti) { D.kesfetti = true; kaydet() }
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && p.min !== undefined)
  const sonuc = h('div', { class: 'sonuc', id: 'sonuc' })
  const tz = () => { sonuc.replaceChildren(...r.cevap.map(q => h('div', { class: hata ? 'eski' : '' }, y('span', q.name), h('b', {}, O.sayi(q.value) + ' ' + birim(q)), /^(link)$/.test(s.connections.find(c => c.id === q.of)?.type) && !s.connections.find(c => c.id === q.of).spring && h('small', {}, Math.abs(q.value) < 1e-9 ? 'sıfır kuvvet' : q.value > 0 ? 'çekme' : 'bası')))) }
  tz()
  const kur = () => { try { const n = coz(s, vals); if (n.uyari.length) hata = n.uyari[0]; else hata = null; r = n } catch (e) { hata = e.message } tz(); sahneCiz(); if (!$('alt').hidden) diyagramCiz() }
  return [
    ps.length > 0 && [h('h2', {}, 'Değiştir, ne olduğuna bak'), ps.map(([k, p]) => { const out = h('output', {}, O.sayi(vals[k]) + ' ' + (p.unit ?? '')); return h('div', { class: 'surgu' }, h('label', { for: 'p-' + k }, p.label ?? k), out, h('input', { id: 'p-' + k, type: 'range', min: p.min, max: p.max, step: p.step ?? 'any', value: vals[k], oninput: e => { vals[k] = +e.target.value; out.textContent = O.sayi(vals[k]) + ' ' + (p.unit ?? ''); kur() } })) }), dugme('Başa al', () => { vals = varsayilan(s); r = coz(s, vals); hata = null; ciz() }, 'sade')],
    h('h2', {}, 'Sonuçlar'), sonuc,
    s.connections.some(c => c.type === 'link' && !c.spring) && h('p', { class: 'kucuk renkler' }, h('i', { class: 'c' }), 'çekme ', h('i', { class: 'b' }), 'bası ', h('i', { class: 'n' }), 'kuvvetsiz'),
    s.predict?.length > 0 && [h('h2', {}, 'Tahminlerin'), s.predict.map((p, i) => { const d = tahminDogru(p), c = D.tahmin[i]; return h('div', { class: 'tahmin ' + (c === d ? 'dogru' : c ? 'yanlis' : '') }, y('p', p.text), h('p', {}, c ? [c === d ? 'Doğru, ' : `Sen “${c}” dedin, aslında `, h('b', {}, d ?? '?'), '.'] : ['Cevap: ', h('b', {}, d ?? '?'), '.'], ' ', c !== d && 'Sürgüyle kendin dene.')) })],
    s.insight && h('p', { class: 'fikir' }, s.insight),
    ileri('Yeni sayılarla kendin çöz', 'coz'),
  ]
}

// --- Kendin çöz ----------------------------------------------------------
function varyant(zorla) {
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && p.min !== undefined), v0 = varsayilan(s)
  if (D.coz.vals && !zorla) { try { r = coz(s, D.coz.vals); vals = D.coz.vals; return } catch { /* yeniden üret */ } }
  vals = v0; r = coz(s, v0)
  const once = r.cevap.map(q => q.value)
  for (let i = 0; i < 60 && ps.length; i++) {
    const v = { ...v0 }
    for (const [k, p] of ps) { const st = p.step ?? (p.max - p.min) / 20, n = Math.floor((p.max - p.min) / st), a = Math.ceil(n * .15), b = Math.floor(n * .85); v[k] = +(p.min + st * (a + Math.floor(Math.random() * Math.max(1, b - a + 1)))).toFixed(6) }
    try { const q = coz(s, v); if (q.uyari.length || q.cevap.every((c, j) => Math.abs(c.value - once[j]) < .08 * Math.abs(once[j]))) continue; vals = v; r = q; break } catch { /* bu sayılar olmuyor */ }
  }
  D.coz = { vals, cevap: {}, deneme: 0 }; kaydet()
}
function teshis(q, xs) {
  const v = q.value, yakin = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * .02, 1e-3)
  if (xs.some(x => yakin(x, v))) return { ok: true }
  const eski = coz(s).cevap.find(c => c.name === q.name).value
  for (const x of xs) {
    if (yakin(-x, v)) return { m: 'Büyüklük doğru, işaret ters. Kuvvetin yönünü (çubuklarda çekme +, bası −) tekrar düşün.' }
    if (yakin(x * 9.81, v)) return { m: 'Kütleyi ağırlığa çevirmeyi unutmuş olabilirsin: W = m·g.' }
    if (yakin(x / 9.81, v)) return { m: 'Bir yerde fazladan g ile çarpmış görünüyorsun.' }
    if (yakin(x * 1000, v) || yakin(x / 1000, v)) return { m: 'Birimi kontrol et, 1000 kat fark var.' }
    if (yakin(x, eski)) return { m: 'Bu, sorunun ilk hâlinin cevabı. Yeni sayılarla çöz.' }
    if (yakin(x * 2, v) || yakin(x / 2, v)) return { m: 'Tam iki kat fark var. İki koldan mı taşınıyor, bir kuvveti iki kez mi saydın?' }
  }
  return { m: 'Tutmadı. Serbest cismi çizip en az bilinmeyen bırakan denklemden başla.' }
}
function pCoz() {
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && p.min !== undefined), qs = r.cevap.slice(0, 3), c = D.coz
  const hepsi = qs.every(q => c.iyi?.[q.name])
  return [
    h('h2', {}, ps.length ? 'Aynı düzenek, yeni sayılar' : 'Şimdi kâğıtta kendin çöz'),
    ps.length > 0 && h('div', { class: 'sonuc' }, ps.map(([k, p]) => h('div', {}, h('span', {}, p.label ?? k), h('b', {}, O.sayi(vals[k]) + ' ' + (p.unit ?? ''))))),
    h('p', {}, 'Kâğıt kalemle çöz, sonucu yaz. Burada ipucu yok; %2’ye kadar yuvarlama farkı kabul.'),
    h('form', { onsubmit: e => {
      e.preventDefault(); c.iyi = {}; c.mesaj = {}; c.deneme = (c.deneme ?? 0) + 1
      for (const q of qs) { const t = teshis(q, O.sayiOku(c.cevap?.[q.name] ?? '')); if (t.ok) c.iyi[q.name] = true; else { c.mesaj[q.name] = c.cevap?.[q.name] ? t.m : 'Boş kaldı.'; if (c.cevap?.[q.name]) takil(`Kendin çöz, ${q.name}: "${c.cevap[q.name]}" yazdı, doğrusu ${O.sayi(q.value)}`) } }
      if (qs.every(q => c.iyi[q.name])) c.sonuc = c.gordu ? 'çözümü gördükten sonra doğru' : 'doğru'
      kaydet(); ciz(false)
    } }, qs.map((q, i) => h('div', { class: 'cevap' + (c.iyi?.[q.name] ? ' dogru' : c.mesaj?.[q.name] ? ' yanlis' : '') }, h('label', { for: 'c-' + i }, y('span', q.name)), h('input', { id: 'c-' + i, inputmode: 'text', autocomplete: 'off', value: c.cevap?.[q.name] ?? '', oninput: e => { (c.cevap ??= {})[q.name] = e.target.value; kaydet() } }), h('span', {}, birim(q)), c.mesaj?.[q.name] && h('p', {}, c.mesaj[q.name]))), !hepsi && h('button', { class: 'ana' }, 'Kontrol et')),
    hepsi && h('p', { class: 'iyi' }, c.gordu ? 'Doğru. Çözümü gördüğün için bir de yeni sayılarla dene.' : 'Doğru! Yardımsız çözdün, bu konuyu anlamışsın.'),
    h('div', { class: 'yan' }, ps.length > 0 && dugme('Yeni sayılar', () => { varyant(true); ciz() }, 'sade'), !hepsi && (c.deneme ?? 0) > 0 && dugme('Çözümü göster', () => { c.gordu = true; kaydet(); ciz(false) }, 'sade')),
    c.gordu && [h('h2', {}, 'Çözüm'), h('ol', { class: 'defter' }, (() => { const Y = O.yol(s, r).adim, T = []; return Y.map(a => { const b = O.bilinenler(r, T); T.push(a.t); return h('li', {}, h('small', {}, O.cisimAdi(s, a.k), ', ', y('span', O.denklemAdi(s, a.eq, a.nokta))), y('div', O.yazi(a.t, b)), a.bulunan.length > 0 && y('b', a.bulunan.map(k => O.etiket(r.unknowns.find(u => u.key === k)) + ' = ' + O.sayi(r.scope[k])).join(',  '))) }) })()), r.cevap.some(q => q.expr) && h('p', {}, r.cevap.filter(q => q.expr).map((q, i) => [i ? ', ' : '', y('span', q.name), ' = ', h('b', {}, O.sayi(q.value) + ' ' + birim(q))]))],
  ]
}

// --- N, V, M diyagramı ---------------------------------------------------
function diyagramCiz() {
  let q; try { q = diyagram(s, r, s.diagrams[0]) } catch (e) { $('alt').textContent = e.message; return }
  const el = $('alt'), W = Math.max(280, el.clientWidth - 32), ser = [['V', 'Kesme', kuvvet()], ['M', 'Moment', kuvvet() + '·' + boy()]]
  const top_ = Math.max(1e-9, ...q.pts.map(p => Math.max(Math.abs(p.V), Math.abs(p.M))))
  if (q.pts.some(p => Math.abs(p.N) > top_ * 1e-6)) ser.unshift(['N', 'Normal', kuvvet()])
  const ns = 'http://www.w3.org/2000/svg', sv = (t, a, x) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); if (x !== undefined) e.textContent = x; return e }
  const H = 74, L = 8, X = x => L + x / q.L * (W - 2 * L), root = sv('svg', { width: W, height: H * ser.length + 4, role: 'img', 'aria-label': 'Kesme ve moment diyagramı' })
  const c = kesit === null ? null : q.at(Math.min(q.L, Math.max(0, kesit)))
  ser.forEach(([k, ad, br], i) => {
    const m = Math.max(1e-9, ...q.pts.map(p => Math.abs(p[k]))), lo = Math.min(0, ...q.pts.map(p => p[k])), hi = Math.max(0, ...q.pts.map(p => p[k])), sp = Math.max(hi - lo, m * .2, 1e-9), y0 = i * H + 20, Y = v => y0 + (hi - v) / sp * (H - 28)
    const e = q.pts.reduce((a, b) => Math.abs(b[k]) > Math.abs(a[k]) + 1e-9 ? b : a)
    root.append(sv('path', { class: 'd' + k, d: `M${X(0)} ${Y(0)}` + q.pts.map(p => `L${X(p.x).toFixed(1)} ${Y(p[k]).toFixed(1)}`).join('') + `L${X(q.L)} ${Y(0)}Z` }), sv('line', { x1: X(0), x2: X(q.L), y1: Y(0), y2: Y(0), class: 'eks' }))
    root.append(sv('text', { x: L, y: i * H + 13 }, c ? `${ad} ${k} = ${O.sayi(c[k])} ${br}` : `${ad}, en büyük ${O.sayi(e[k])} ${br} (x = ${O.sayi(e.x)} ${boy()})`))
  })
  if (c) root.append(sv('line', { x1: X(c.x), x2: X(c.x), y1: 0, y2: H * ser.length, class: 'kes' }))
  const sl = $('kesit') ?? h('input', { id: 'kesit', type: 'range', min: 0, step: 'any', 'aria-label': 'Kesit yeri', oninput: e => { kesit = +e.target.value; diyagramCiz(); sahneCiz() } })
  sl.max = q.L; if (kesit === null) sl.value = q.L / 2
  if (el.contains(sl)) { el.querySelector('svg').replaceWith(root); el.querySelector('p').textContent = kes(c) } else el.replaceChildren(root, sl, h('p', { class: 'kucuk' }, kes(c)))
  function kes(c) { return c ? `Kesit: x = ${O.sayi(c.x)} ${boy()}` : 'Kaydırıp kirişi istediğin yerden kes.' }
}

// --- Soru ekleme ve canlı bağlantı --------------------------------------
function ekle(ham, a = 'tahmin') { const q = hazirla(ham); if (ORNEK.some(o => o.id === q.id)) q.id += '-yeni'; kitap.delete(q.id); kitap.set(q.id, q); try { localStorage.setItem('statik:sahneler', JSON.stringify([...kitap.values()].filter(x => !ORNEK.includes(x)).slice(-30))) } catch { /* yer yok */ } if (a) ac(q.id, a); return q.id }
$('ekle').onclick = () => { $('hata').textContent = ''; $('kutu').showModal() }
$('kapat').onclick = () => $('kutu').close()
$('kur').onclick = () => { const t = $('json').value; try { ekle(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); $('json').value = ''; $('kutu').close() } catch (e) { $('hata').textContent = e instanceof SyntaxError ? 'Bu geçerli bir sahne metni değil.' : e.message } }
$('dosya').onchange = async e => { const f = e.target.files[0]; if (f) $('json').value = await f.text(); e.target.value = '' }
$('kopyala').onclick = async () => { const q = structuredClone(s); delete q.image; const t = JSON.stringify(q); try { await navigator.clipboard.writeText(t); $('hata').textContent = 'Açık sahne kopyalandı.' } catch { $('json').value = t; $('json').select() } }
$('sahne').onchange = e => ac(e.target.value)
$('onden').onclick = e => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); sahneCiz() }
$('ortala').onclick = () => view?.ortala(on())

async function baglan() {
  const c = globalThis.claude; if (!c?.use) return
  c.use('db').then(async d => {
    if (!d) return
    db = d; let sonAktif, ilk = true
    const al = new Map(), dene = () => { if (!sonAktif) return; const id = al.get(sonAktif.id); if (id && sonAktif.anahtar !== acilan) { acilan = sonAktif.anahtar; try { localStorage.setItem('statik:acilan', acilan) } catch { /* yok */ } ac(id); $('duyur').textContent = 'Yeni soru geldi: ' + s.title } else if (ilk) liste(); ilk = false }
    let acilan; try { acilan = localStorage.getItem('statik:acilan') } catch { /* yok */ }
    d.collection('sahneler').onSnapshot(q => { for (const x of q.docs) { const v = x.data(); try { al.set(x.id, ekle(v.json ?? v.sahne, null)) } catch (e) { $('duyur').textContent = `"${v.title ?? x.id}" açılamadı: ${e.message}` } } liste(); dene() }, () => {})
    d.doc('durum/aktif').onSnapshot(q => { if (!q.exists) return; const v = q.data(); sonAktif = { id: v.id, anahtar: v.id + ':' + (v.rev ?? 0) }; dene() }, () => {})
  }).catch(() => {})
  c.use('desktop').then(async d => {
    if (!d) return
    d.app?.dock?.setIcon(simge()).catch(() => {})
    const b = $('kurapp'), st = await d.install?.state().catch(() => 'unavailable')
    if (!d.app && st === 'available') { b.hidden = false; b.onclick = () => d.install.request().then(x => { if (x === 'installed') b.hidden = true }).catch(() => {}) }
  }).catch(() => {})
}
function simge() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')
  g.fillStyle = '#17191c'; g.beginPath(); g.roundRect(0, 0, 256, 256, 56); g.fill()
  g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); g.moveTo(52, 184); g.lineTo(204, 184); g.lineTo(128, 92); g.closePath(); g.stroke()
  g.strokeStyle = g.fillStyle = '#ff6a2b'; g.lineWidth = 14; g.beginPath(); g.moveTo(128, 22); g.lineTo(128, 58); g.stroke(); g.beginPath(); g.moveTo(104, 52); g.lineTo(152, 52); g.lineTo(128, 84); g.fill()
  return c.toDataURL('image/png')
}

view = gorunumKur($('stage'), $('etiketler'))
if (!view) $('uyari').textContent = 'Tarayıcın 3B çizimi desteklemiyor. Adımlar yine çalışır.'
try { for (const q of JSON.parse(localStorage.getItem('statik:sahneler') ?? '[]')) try { const v = hazirla(q); kitap.set(v.id, v) } catch { /* eski kayıt */ } } catch { /* kayıt yok */ }
const gomulu = JSON.parse($('gomulu').textContent)
let acildi = false
if (gomulu) try { ekle(gomulu); acildi = true } catch (e) { ac(ORNEK[0].id); $('duyur').textContent = 'Gömülü soru açılamadı: ' + e.message; acildi = true }
if (!acildi) ac(ORNEK[0].id)
globalThis.claude?.hot?.snapshot?.(() => ({ id: s.id, adim }))
globalThis.claude?.hot?.ready?.(d => { if (d?.id && kitap.has(d.id)) ac(d.id, d.adim) })
new ResizeObserver(() => { if (!$('alt').hidden) diyagramCiz() }).observe($('alt'))
baglan()
