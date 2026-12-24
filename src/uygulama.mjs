import { coz, dogrula, denetle, varsayilan, diyagram, etkiler, cismi, add, mul, sub, len, dot, cross } from './motor.mjs'
import { degiskenler } from './ifade.mjs'
import * as O from './anlat.mjs'
import { gorunumKur, altYazi } from './gorunum.mjs'
import { eskidenCevir } from './eski.mjs'
import { parcalariAc } from './hafiza.mjs'
import ORNEK from './ornekler.mjs'

const $ = id => document.getElementById(id)
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== null && v !== false) k.startsWith('on') ? e[k] = v : k === 'class' ? e.className = v : e.setAttribute(k, v === true ? '' : v)
  for (const k of kids.flat(9)) if (k !== null && k !== undefined && k !== false) e.append(k)
  return e
}
const y = (tag, text, props) => altYazi(h(tag, props), text)

const kitap = new Map(ORNEK.map(s => [s.id, s]))
let s, cs, r, vals, deg, secili, uyari = null, takili = false, olcekF = 1, olcekW = 1, adimF = 1, diyAcik = false, kesit = null, sis, sc, db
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
  const q = { ...s, points: { ...s.points, ...deg.nokta }, loads: (s.loads ?? []).map((l, i) => { const id = yukId(l, i); return deg.kuv[id] ? { ...l, force: deg.kuv[id] } : id in deg.oran ? { ...l, w0: `(${l.w0})*(${deg.oran[id]})`, w1: `(${l.w1})*(${deg.oran[id]})` } : l }) }
  const c = coz(q, vals)
  cs = q; r = c; takili = false; uyari = c.uyari[0] ? 'Artık dengede değil. ' + c.uyari[0] : null
}
function ac(id) {
  s = kitap.get(id); sifirla(); kesit = null; diyAcik = false
  const F = [...r.unknowns.map(u => u.comp[0] === 'm' || u.comp === 'M' ? 0 : Math.abs(u.value)), ...r.knowns.filter(l => !l.spread).map(l => l.parts[0].F ? len(l.parts[0].F) : 0)]
  const enb = Math.max(...F, 1e-9); olcekF = 1.45 / enb
  olcekW = 1.05 / Math.max(1e-9, ...r.knowns.filter(l => l.spread).flatMap(l => [Math.abs(l.spread.a), Math.abs(l.spread.b)]))
  const p = 10 ** Math.floor(Math.log10(enb / 50)); adimF = [1, 2, 5, 10].map(x => x * p).find(x => x >= enb / 60)
  secili = O.secilebilir(s)[0]
  $('baslik').textContent = s.title
  liste(); solPanel(); cipler(); sis?.cerceve(cs, r); cerceveSc(); ciz(); kaydet()
}
function sifirla() { deg = { kuv: {}, nokta: {}, oran: {} }; vals = varsayilan(s); uygula() }
function liste() {
  const son = [...kitap.values()].filter(q => !ORNEK.includes(q)).reverse(), op = q => h('option', { value: q.id }, q.title)
  $('sahne').replaceChildren(...(son.length ? [h('optgroup', { label: 'Senin soruların' }, son.map(op))] : []), h('optgroup', { label: 'Örnekler' }, ORNEK.map(op)))
  $('sahne').value = s.id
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
    const par = cismi(s, e.t.body).type === 'particle', ad = e.known ? O.yukEtiketi(e.load) : O.etiket(e.u), key = e.known ? e.key : e.con.id
    const i = e.known ? (cs.loads ?? []).indexOf(e.load) : -1
    if (e.spread) { yay.push({ ...e.spread, ad: `${ad} ${O.sayi(len(e.t.F))} ${kuvvet()}`, key, olcek: olcekW, tut: true }); continue }
    if (e.t.M && !e.t.F) {
      const v = e.known ? len(e.t.M) : e.value * len(e.t.M); if (Math.abs(v) < 1e-9) continue
      mom.push({ p: e.t.r ?? merkez(e.t.body), ax: e.t.M, isaret: Math.sign(v), ad: `${ad} ${O.sayi(Math.abs(v))} ${momentBirim()}`, key, tur: e.known || e.con.type === 'moment' ? 'yuk' : 'tepki' }); continue
    }
    const v = e.known ? 1 : e.value, m = Math.abs(v) * len(e.t.F)
    if (m < 1e-7 / olcekF && !e.known) continue
    const yon = m > 1e-12 ? mul(e.t.F, Math.sign(v)) : sonYon[key] ?? [0, -1, 0]
    const uc = e.known ? !(e.load.hang || par) : hat(e.con) ? v < 0 : !(par && !sistem)
    const ayni = e.known && (e.load.hang || par) ? false : uc
    out.push({ p: e.t.r, F: yon, boy: m * olcekF, ad: `${ad} ${O.sayi(m)} ${kuvvet()}`, key, uc: ayni, tur: e.known || e.con.type === 'force' ? 'yuk' : hat(e.con) ? (v < 0 ? 'basi' : 'cekme') : 'tepki', tut: e.known, kaydir: e.known && !e.load.hang ? kaydirma(s.loads[i]) : null })
  }
  return { oklar: out, momentler: mom, yayili: yay }
}
const sonYon = {}

// --- Çizim ---------------------------------------------------------------
const kume = () => new Set(O.uyeler(s, secili))
function cerceveSc() { sc?.cerceve(cs, r, secili === '*' ? null : kume()); }
function ciz() {
  const K = kume(), tum = secili === '*', E = etkiler(r, [...K])
  const halka = tum ? [] : E.filter(e => !e.known && e.t.r).map(e => ({ p: e.t.r, key: e.con.id, tur: hat(e.con) ? e.value < 0 ? 'basi' : 'cekme' : 'tepki' }))
  let ks = null
  if (diyAcik && kesit !== null) { const q = s.diagrams[0], n = p => typeof p === 'string' ? r.P[p] : p, a = n(q.from), b = n(q.to), u = mul(sub(b, a), 1 / len(sub(b, a))); ks = { p: add(a, mul(u, kesit)), u } }
  sis?.ciz(cs, r, { secili: tum ? null : K, ...oklar(Object.keys(s.bodies), true), halkalar: halka, kesit: ks })
  sc?.ciz(cs, r, { iso: K, ...oklar([...K], false) })
  $('uyari').hidden = !uyari; $('uyari').textContent = uyari ?? ''
  document.body.classList.toggle('bozuk', !!uyari && !takili)
  $('basaal').hidden = !(Object.values(deg).some(x => Object.keys(x).length) || Object.entries(varsayilan(s)).some(([k, v]) => vals[k] !== v))
  surguYaz(); tablo(E)
  if (diyAcik) diyagramCiz()
}

/** Bir yük elle çekildiyse, onu belirleyen sürgünün sayısı artık geçerli değildir. */
const elle = k => (s.loads ?? []).some((l, i) => (yukId(l, i) in deg.kuv || yukId(l, i) in deg.oran) && [...(l.force ?? []), l.w0, l.w1].some(x => degiskenler(x).includes(k))) || Object.keys(deg.nokta).some(n => s.points[n].some(x => degiskenler(x).includes(k)))
function surguYaz() { for (const o of $('bilgi').querySelectorAll('output')) { const k = o.dataset.k, e = elle(k); o.textContent = e ? 'elle ayarlandı' : O.sayi(vals[k]) + ' ' + (s.params[k].unit ?? ''); o.className = e ? 'elle' : '' } }

const NEDEN = { pin: 'Kaydırmaz, dönmeye izin verir', roller: 'Yalnız yüzeye dik iter', cable: 'Yalnız kendi boyunca çeker', rope: 'Yalnız kendi boyunca çeker', link: 'Yalnız kendi boyunca çeker ya da iter', fixed: 'Ne kaydırır ne döndürür', bearing: 'Yalnız eksenine dik tutar', force: 'Aranan kuvvet', moment: 'Aranan moment' }
/** Serbest cisimdeki her ok neyin yerine geldi? */
function tablo(E) {
  const g = new Map()
  for (const e of E) { const k = e.known ? e.key : e.con.id; if (!g.has(k)) g.set(k, []); g.get(k).push(e) }
  $('tablo').replaceChildren(...[...g].map(([k, es]) => {
    const e = es[0], c = e.con, bil = new Map(es.map(x => [x.known ? x.key : x.u.key, x]))
    const deger = [...bil.values()].map(x => { const m = !x.t.F, v = x.known ? len(x.t.F ?? x.t.M) : x.value; return `${x.known ? O.yukEtiketi(x.load) : O.etiket(x.u)} = ${O.sayi(v)} ${m ? momentBirim() : kuvvet()}` })
    const ek = c?.type === 'link' && Math.abs(e.value) > 1e-9 ? (e.value > 0 ? ', şu an çekiyor' : ', şu an itiyor') : ''
    return h('li', { 'data-key': k, class: e.known ? 'yuk' : c && hat(c) ? e.value < 0 ? 'basi' : 'cekme' : 'tepki', onpointerenter: () => isaretle(k), onpointerleave: () => isaretle(null) }, h('b', {}, e.known ? e.load.name ?? 'Yük' : O.ad(c)), h('span', {}, deger.map((d, i) => [i ? ', ' : '', y('span', d)])), h('small', {}, e.known ? e.spread ? 'Verilen yayılı yük, oklar bileşkesi kadar eder' : 'Verilen yük' : NEDEN[c.type] + ek))
  }))
}
function isaretle(k) { sis?.isaretle(k); sc?.isaretle(k); for (const e of $('tablo').children) e.classList.toggle('par', !!k && e.dataset.key === k) }

function cipler() {
  const S = O.secilebilir(s)
  $('cipler').replaceChildren(...S.map(k => h('button', { type: 'button', 'aria-pressed': String(k === secili), onclick: () => sec(k) }, O.cisimAdi(s, k))))
  $('cipler').hidden = S.length < 2
}
function sec(k) { if (k === secili) return; secili = k; cipler(); cerceveSc(); sc?.ortala(on()); ciz(); $('cipler').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); kaydet() }

// --- Sol alt: soru ve ölçüler --------------------------------------------
function solPanel() {
  const img = typeof s.image === 'string' && /^(data:image\/(png|jpeg|webp|gif);|\/_blob\/)/.test(s.image) ? h('img', { src: s.image, alt: 'Sorunun fotoğrafı' }) : null
  const ps = Object.entries(s.params ?? {}).filter(([, p]) => typeof p === 'object' && p.min !== undefined), bil = [...(s.given ?? []), ...(s.assumptions ?? [])]
  $('bilgi').replaceChildren(...[
    (s.question || img || bil.length) && h('details', { open: !ORNEK.includes(kitap.get(s.id)) }, h('summary', {}, 'Soru ve okunan veriler'), s.question && h('p', {}, s.question), img, bil.length > 0 && h('ul', {}, bil.map(t => h('li', {}, t)))),
    ps.length > 0 && h('div', { class: 'surguler' }, ps.map(([k, p]) => {
            return h('div', { class: 'surgu' }, h('label', { for: 'p-' + k }, p.label ?? k), h('output', { 'data-k': k }), h('input', { id: 'p-' + k, type: 'range', min: p.min, max: p.max, step: p.step ?? 'any', value: vals[k], oninput: e => {
        const once = vals[k]; vals[k] = +e.target.value
        // Sürgü, bağlı olduğu yükü elle çekilmiş hâlinden geri alır
        ;(s.loads ?? []).forEach((l, i) => { if ([...(l.force ?? []), l.w0, l.w1].some(x => degiskenler(x).includes(k))) { delete deg.kuv[yukId(l, i)]; delete deg.oran[yukId(l, i)] } })
        for (const n in deg.nokta) if (s.points[n].some(x => degiskenler(x).includes(k))) delete deg.nokta[n]
        try { uygula() } catch (err) { vals[k] = once; takili = true; uyari = err.message }
        ciz(); kaydet()
      } }))
    })),
  ].filter(Boolean))
  $('diy').hidden = !s.diagrams?.length; $('diy').setAttribute('aria-pressed', String(diyAcik)); $('alt').hidden = !diyAcik
}

// --- Çekme ---------------------------------------------------------------
const yuvarla = (x, a) => Math.round(x / a) * a
const olay = {
  uzerinde: isaretle, sec: k => sec(O.secilebilir(s).find(q => q === k) ?? secili),
  cekBasla: () => { $('ipucu').hidden = true; try { localStorage.setItem('statik:cekti', '1') } catch { /* yok */ } },
  cekBitti: () => kaydet(),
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
  if (!db) return
  clearTimeout(bekle); bekle = setTimeout(() => db.doc('ilerleme/' + s.id).set({ baslik: s.title, bakilanCisim: O.cisimAdi(s, secili), degistirdi: !$('basaal').hidden, yukler: r.knowns.map(l => `${l.load.name ?? l.id}: ${O.sayi(len(l.parts[0].F ?? l.parts[0].M))}`), bilinmeyenler: r.unknowns.map(u => `${O.etiket(u)} = ${O.sayi(u.value)}`), uyari }).catch(() => {}), 1200)
}
function ekle(ham, goster = true) {
  const q = hazirla(ham); if (ORNEK.some(o => o.id === q.id)) q.id += '-yeni'
  kitap.delete(q.id); kitap.set(q.id, q)
  try { localStorage.setItem('statik:sahneler', JSON.stringify([...kitap.values()].filter(x => !ORNEK.includes(x)).slice(-30))) } catch { /* yer yok */ }
  if (goster) ac(q.id); return q.id
}
async function baglan() {
  const c = globalThis.claude; if (!c?.use) return
  c.use('db').then(d => {
    if (!d) return
    db = d; let aktif, acilan; const al = new Map()
    try { acilan = localStorage.getItem('statik:acilan') } catch { /* yok */ }
    const dene = () => { const id = aktif && al.get(aktif.id); if (!id || aktif.anahtar === acilan) return; acilan = aktif.anahtar; try { localStorage.setItem('statik:acilan', acilan) } catch { /* yok */ } ac(id) }
    d.collection('sahneler').onSnapshot(q => { for (const x of q.docs) { const v = x.data(); try { al.set(x.id, ekle(v.json ?? v.sahne, false)) } catch (e) { uyari = `"${v.title ?? x.id}" açılamadı: ${e.message}`; $('uyari').hidden = false; $('uyari').textContent = uyari } } if (al.has(s.id) && kitap.get(s.id) !== s && !Object.values(deg).some(o => Object.keys(o).length)) s = kitap.get(s.id); liste(); dene() }, () => {})
    d.doc('durum/aktif').onSnapshot(q => { if (!q.exists) return; const v = q.data(); aktif = { id: v.id, anahtar: v.id + ':' + (v.rev ?? 0) }; dene() }, () => {})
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

// --- Düğmeler ------------------------------------------------------------
const on = () => $('onden').getAttribute('aria-pressed') === 'true'
$('sahne').onchange = e => ac(e.target.value)
$('onden').onclick = e => { e.currentTarget.setAttribute('aria-pressed', String(!on())); sis?.ortala(on()); sc?.ortala(on()) }
$('basaal').onclick = () => { sifirla(); solPanel(); ciz(); kaydet() }
$('diy').onclick = () => { diyAcik = !diyAcik; if (!diyAcik) kesit = null; solPanel(); ciz() }
$('ekle').onclick = () => { $('hata').textContent = ''; $('kutu').showModal() }
$('kapat').onclick = () => $('kutu').close()
$('kur').onclick = () => { const t = $('json').value; try { ekle(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); $('json').value = ''; $('kutu').close() } catch (e) { $('hata').textContent = e instanceof SyntaxError ? 'Bu geçerli bir sahne metni değil.' : e.message } }
$('dosya').onchange = async e => { const f = e.target.files[0]; if (f) $('json').value = await f.text(); e.target.value = '' }
$('kopyala').onclick = async () => { const q = structuredClone(s); delete q.image; const t = JSON.stringify(q); try { await navigator.clipboard.writeText(t); $('hata').textContent = 'Açık sahne kopyalandı.' } catch { $('json').value = t; $('json').select() } }

sis = gorunumKur($('sis'), { ...olay, dondu: p => sc?.esle(p) })
sc = sis && gorunumKur($('sc'), { ...olay, dondu: p => sis?.esle(p) })
if (!sis) { $('sis').textContent = 'Tarayıcın 3B çizimi desteklemiyor.' }
try { $('ipucu').hidden = !!localStorage.getItem('statik:cekti') } catch { /* yok */ }
try { for (const q of JSON.parse(localStorage.getItem('statik:sahneler') ?? '[]')) try { const v = hazirla(q); kitap.set(v.id, v) } catch { /* eski kayıt */ } } catch { /* kayıt yok */ }
const gomulu = JSON.parse($('gomulu').textContent)
let acildi = false
if (gomulu) try { ekle(gomulu); acildi = true } catch (e) { console.error(e) }
if (!acildi) ac(ORNEK[0].id)
globalThis.claude?.hot?.snapshot?.(() => ({ id: s.id, secili, deg, vals }))
globalThis.claude?.hot?.ready?.(d => { if (d?.id && kitap.has(d.id)) { ac(d.id); try { deg = d.deg; vals = d.vals; uygula(); sec(d.secili); solPanel(); ciz() } catch { ac(d.id) } } })
new ResizeObserver(() => { if (diyAcik) diyagramCiz() }).observe($('alt'))
globalThis.__statik = { sis, sc, durum: () => ({ secili, uyari, cevap: Object.fromEntries(r.unknowns.map(u => [u.key, u.value])) }) }
baglan()
