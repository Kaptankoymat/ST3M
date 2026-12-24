// Komut satırı: sahneyi denetler, çözer, iki modeli karşılaştırır ve yayına hazırlar.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { coz, denetle, dogrula, varsayilan, diyagram } from './motor.mjs'
import * as O from './anlat.mjs'
import { birlestir, topla, parcalariAc, kullanilanParcalar, ozet, ilerlet, bosListe } from './hafiza.mjs'
import HAZIR from './parcalar.mjs'

const [, , komut, ...arg] = process.argv
const oku = f => JSON.parse(readFileSync(f, 'utf8'))
const YARDIM = `Kullanım:
  node statik.mjs hazirla sahne-listesi|sahne.json klasor [--liste liste.json] [--model model.json]... [--foto adres]
                                                Farkları işle, denetle, gönderilecek belgeleri ve yeni hafıza listesini yaz
  node statik.mjs kontrol sahne.json            Denetle, çöz, çözüm yolunu yaz
  node statik.mjs karsilastir a.json b.json     Bağımsız iki modelin cevaplarını karşılaştır
  node statik.mjs gom sahne.json sablon.html cikti.html       Sahneyi tek dosyalık sayfaya göm`

function incele(f, ham = oku(f)) {
  if (ham.base) throw Error('Bu bir fark dosyası. Önce hazirla komutunu çalıştır, sonra onun yazdığı tam-sahne.json dosyasını ver.')
  const s = parcalariAc(denetle(ham)), r = coz(s), sorun = [], not = []
  if (r.belirsiz.length) sorun.push(`Tek çözüm yok: ${r.belirsiz.join(', ')} belirlenemiyor. Fazla mesnet ya da eksik mafsal olabilir.`)
  if (!dogrula(s, r).ok) sorun.push('Bağımsız denge kontrolü tutmadı.')
  sorun.push(...r.uyari)
  if (!s.ask?.length) sorun.push('"ask" boş: sorunun istediği büyüklükleri ekle.')
  if (!s.given?.length) not.push('"given" yok: öğrenci okuduğun verileri şekille karşılaştıramaz.')
  const kul = new Set()
  const gez = x => { if (typeof x === 'string') kul.add(x); else if (x && typeof x === 'object') Object.values(x).forEach(gez) }
  for (const k of ['bodies', 'connections', 'loads', 'dims', 'angles', 'scenery', 'diagrams', 'labels']) gez(s[k])
  const bos = Object.keys(s.points).filter(p => !kul.has(p)); if (bos.length) not.push(`Kullanılmayan nokta: ${bos.join(', ')}`)
  const v0 = varsayilan(s)
  for (const [k, p] of Object.entries(s.params ?? {})) if (typeof p === 'object' && p.min !== undefined) {
    if (!(p.min <= p.value && p.value <= p.max)) sorun.push(`${k}: değer min-max aralığının dışında.`)
    for (const v of [p.min, p.max]) try { const q = coz(s, { ...v0, [k]: v }); if (q.uyari.length) not.push(`${k}=${v} iken: ${q.uyari[0]} (aralığı daraltabilirsin)`) } catch (e) { not.push(`${k}=${v} iken: ${e.message} (aralığı daraltabilirsin)`) }
  }
  for (const d of s.diagrams ?? []) diyagram(s, r, d)
  return { s, r, sorun, not }
}

/** Karşılaştırmada N/kN ve m/mm farkı "farklı sonuç" sayılmasın. */
const KUV = { N: 1, kN: 1e3, MN: 1e6 }, BOY = { m: 1, cm: .01, mm: .001 }
function olcek(s, c) {
  if (c.expr !== undefined && !/^\s*\w+\.\w+\s*$/u.test(c.expr)) return 1
  const k = c.comp ?? c.expr?.split('.')[1]?.trim() ?? 'T', m = k === 'M' || /^m[xyz]$/.test(k)
  return (KUV[s.units?.force ?? 'N'] ?? 1) * (m ? BOY[s.units?.length ?? 'm'] ?? 1 : 1)
}

/** Veritabanından gelen dosyanın biçimi ortama göre değişebilir; içindeki aranan nesneyi bulur. */
function bul(f, uygun) {
  const m = readFileSync(f, 'utf8'), aday = []
  const dene = x => { try { aday.push(JSON.parse(x)) } catch { /* bu parça JSON değil */ } }
  dene(m); if (!aday.length) for (const l of m.split('\n')) if (l.trim().startsWith('{')) dene(l)
  if (!aday.length) dene(m.slice(m.indexOf('{'), m.lastIndexOf('}') + 1))
  const gez = x => { if (!x || typeof x !== 'object') return null; if (uygun(x)) return x; if (typeof x.json === 'string') { const y = gez(JSON.parse(x.json)); if (y) return y } for (const v of Object.values(x)) { const y = gez(v); if (y) return y } return null }
  for (const a of aday) { const y = gez(a); if (y) return y }
  return null
}
/** Sayfadaki "sahne" koleksiyonunun dosyası ya da tek sahne dosyası. */
function taslakOku(f) {
  const satir = [], gez = x => { if (!x || typeof x !== 'object') return; if (x.data && typeof x.data === 'object' && /^\d/.test(x.id ?? '')) satir.push(x); else Object.values(x).forEach(gez) }
  const m = readFileSync(f, 'utf8'); let tek
  try { tek = JSON.parse(m); gez(tek) } catch { for (const l of m.split('\n')) if (l.trim().startsWith('{')) try { gez(JSON.parse(l)) } catch { /* bu satır belge değil */ } }
  if (satir.length) return { fark: topla(satir.map(x => ({ ...x.data, sira: parseFloat(x.id) }))), canli: true }
  if (!tek) throw Error('Dosyada sahne ya da canlı bölüm bulunamadı.')
  return { fark: tek, canli: false }
}
function gonder(taslakYolu, klasor, sec) {
  const { fark, canli } = taslakOku(taslakYolu), havuz = new Map(), kendi = dirname(fileURLToPath(import.meta.url))
  mkdirSync(klasor, { recursive: true })
  const al = f => { const m = bul(f, x => x.bodies && x.connections || x.parca && x.ad); if (m) havuz.set(m.parca ? 'parca-' + m.ad : m.id, m) }
  for (const d of [join(kendi, '../ornekler'), join(kendi, '../../ornekler')]) if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.json')) al(join(d, f))
  for (const f of readdirSync(klasor)) if (/^model-.*\.json$/.test(f)) al(join(klasor, f))
  sec.model.forEach(al)
  if (canli && fark.base) throw Error('"base" canlı bölümlerde kullanılmaz. Farkı sahne.json dosyasına yazıp komuta onu ver.')
  let s = fark, aynen = []
  if (fark.base) {
    const b = havuz.get(fark.base); if (!b) throw Error(`"${fark.base}" modeli bulunamadı. Veritabanındaki model/${fark.base} belgesini dosyaya alıp --model ile ver.`)
    if (!fark.id || fark.id === fark.base) throw Error('Yeni sahneye kendi "id" adını ver.')
    if (!fark.title) throw Error('Yeni sahneye "title" yaz.')
    s = birlestir(b, fark)
    const deger = p => typeof p === 'object' ? p.value : p, fp = fark.params ?? {}
    aynen = [...Object.entries(s.params ?? {}).filter(([k]) => !(k in fp)).map(([k, p]) => `${p.label ?? k} = ${deger(p)} ${p.unit ?? ''}`.trim()),
      ...Object.entries(s.points).filter(([k, p]) => !(k in (fark.points ?? {})) && p.some(x => typeof x === 'number' ? x !== 0 : /\d/.test(x))).map(([k, p]) => `${k} (${p.join('; ')})`),
      ...(s.loads ?? []).filter(l => !(fark.loads ?? []).some(q => q.id === l.id)).map(l => `${l.name ?? l.id}: ${JSON.stringify(l.force ?? l.moment ?? [l.w0, l.w1])}`),
      ...s.connections.filter(c => !(fark.connections ?? []).some(q => q.id === c.id)).map(c => `${c.name ?? c.id} [${c.type}]`)]
  }
  const pk = kullanilanParcalar(s)
  for (const p of pk) if (!s.parts?.[p] && !HAZIR[p]) { const m = havuz.get('parca-' + p); if (!m) throw Error(`"${p}" parçası bulunamadı. Tanımını "parts" içine yaz ya da model/parca-${p} belgesini --model ile ver.`); s = { ...s, parts: { ...s.parts, [p]: m.parca } } }
  if (!/^[a-z0-9-]{1,60}$/.test(s.id ?? '')) throw Error('"id" kısa, küçük harfli ve ASCII olmalı: "vinc-kolu".')
  const { r, sorun, not } = incele(null, s)
  if (sorun.length) return console.log('SORUN VAR\n  ' + [...sorun, ...not].join('\n  ')), process.exitCode = 1
  if (sec.foto) s = { ...s, image: sec.foto }
  const yaz = (ad, x) => { const f = join(klasor, ad); writeFileSync(f, JSON.stringify(x)); return f }, is = []
  yaz('tam-sahne.json', s)
  const soru = canli ? sec.foto ? [['sahne/90', yaz('foto.json', { image: sec.foto })]] : [] : [['sahne/1', yaz('bolum.json', { ...s, fbd: s.fbd ?? O.incelenecek(s), son: true })]]
  // Hafıza: farkla yazılan sahne eski modelin tekrarıdır, ayrı kayıt olmaz
  const yeni = [], { image, ...temiz } = s
  if (!fark.base) { yeni.push({ id: s.id, ad: s.title ?? s.id, tur: 'model', ozet: ozet(s) }); is.push(['model/' + s.id, yaz(`model-${s.id}.json`, { json: JSON.stringify(temiz) })]) }
  for (const [p, d] of Object.entries(fark.parts ?? {})) if (pk.includes(p)) { yeni.push({ id: 'parca-' + p, ad: p, tur: 'parça', ozet: `${d.length} çizim öğesi` }); is.push(['model/parca-' + p, yaz(`model-parca-${p}.json`, { json: JSON.stringify({ ad: p, parca: d }) })]) }
  const L = ilerlet(sec.liste ? bul(sec.liste, x => Array.isArray(x.aktif)) : bosListe(), { id: s.id, kullanilan: [fark.base, ...pk.filter(p => !fark.parts?.[p]).map(p => 'parca-' + p)].filter(Boolean), yeni })
  is.push(['durum/kutuphane', yaz('liste.json', L)])
  console.log(`TAMAM: ${s.title}`); for (const q of r.cevap) console.log(`  ${q.name} = ${O.sayi(q.value, 4)} ${q.unit ?? ''}`)
  if (aynen.length) console.log(`\nESKİ MODELDEN AYNEN GELENLER, yeni şekille karşılaştır:\n  ${aynen.join('\n  ')}`)
  if (fark.base && JSON.stringify(havuz.get(fark.base).units ?? {}) !== JSON.stringify(s.units ?? {})) console.log('\nDİKKAT: birimler eski modelden farklı. Devralınan her yükü ve ölçüyü yeni birime çevir.')
  if (not.length) console.log('\nNOTLAR\n  ' + not.join('\n  '))
  const yazdir = q => q.forEach(([p, f]) => console.log(`  ${p}  ←  ${f}`))
  if (soru.length) { console.log('\nSORUNUN SAYFASINA YAZ'); yazdir(soru) }
  console.log('\nHAFIZA SAYFASINA TEK ÇAĞRIDA YAZ (varsa belgenin sürümünü de ver)'); yazdir(is)
}

try {
  if (komut === 'kontrol' && arg[0]) {
    const { s, r, sorun, not } = incele(arg[0]), b = s.units?.force ?? 'N'
    console.log(`${s.title ?? arg[0]}: ${r.denklem} denklem, ${r.unknowns.length} bilinmeyen\n\nCEVAPLAR`)
    for (const q of r.cevap) console.log(`  ${q.name} = ${O.sayi(q.value, 4)} ${q.unit ?? ''}`)
    console.log(`\nBÜTÜN BİLİNMEYENLER (${b})`)
    for (const u of r.unknowns) console.log(`  ${u.key.padEnd(10)} ${O.etiket(u).padEnd(8)} ${O.sayi(u.value, 3)}`)
    if (!r.belirsiz.length) { console.log('\nÇÖZÜM YOLU'); const T = []; for (const a of O.yol(s, r).adim) { const bil = O.bilinenler(r, T); T.push(a.t); console.log(`  ${O.cisimAdi(s, a.k)}, ${O.denklemAdi(s, a.eq, a.nokta)}:  ${O.yazi(a.t, bil)}   ${a.bulunan.length ? a.bulunan.map(k => O.etiket(r.unknowns.find(u => u.key === k)) + ' = ' + O.sayi(r.scope[k])).join(', ') : '(sonraki denklemle birlikte çözülür)'}`) }
      const bos = r.denklem - r.unknowns.length; if (bos > 0) console.log(`  Not: ${bos} denklem fazladan: bir parça, yük etkimeyen bir yönde serbest (kendi ekseninde dönme ya da paralel çubuklarla yana kayma). Şekil de böyleyse sorun değil; değilse eksik bir mesnet vardır.`) }
    for (const d of s.diagrams ?? []) { const q = diyagram(s, r, d), m = q.pts.reduce((a, p) => Math.abs(p.M) > Math.abs(a.M) ? p : a); console.log(`\nDİYAGRAM ${d.body}: |M| en büyük ${O.sayi(Math.abs(m.M), 3)}, x = ${O.sayi(m.x, 3)}`) }
    if (not.length) console.log('\nNOTLAR\n  ' + not.join('\n  '))
    console.log(sorun.length ? '\nSORUN VAR\n  ' + sorun.join('\n  ') : '\nTAMAM: denge sağlanıyor ve çözüm tek. Bu, şeklin doğru okunduğunu kanıtlamaz.')
    process.exitCode = sorun.length ? 1 : 0
  } else if (komut === 'hazirla' && arg[1]) {
    const sec = { model: [], liste: null, foto: null }
    for (let i = 2; i < arg.length; i += 2) { const k = arg[i].replace(/^--/, ''); if (!(k in sec) || !arg[i + 1]) throw Error(`Anlaşılmayan seçenek: ${arg[i]}`); k === 'model' ? sec.model.push(arg[i + 1]) : sec[k] = arg[i + 1] }
    gonder(arg[0], arg[1], sec)
  } else if (komut === 'karsilastir' && arg[1]) {
    const [a, b] = arg.slice(0, 2).map(f => { try { const q = incele(f), k = q.sorun.filter(x => !q.r.uyari.includes(x)); for (const u of q.r.uyari) console.log(`  uyarı (${f}): ${u}`); return k.length ? { hata: k[0] } : Object.fromEntries(q.r.cevap.map(c => [c.name, c.value * olcek(q.s, c)])) } catch (e) { return { hata: e.message } } })
    let fark = false
    if (a.hata || b.hata) { fark = true; console.log('  1. model:', a.hata ?? 'çözüldü', '\n  2. model:', b.hata ?? 'çözüldü') }
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], z = b[k], m = Math.max(Math.abs(x ?? 0), Math.abs(z ?? 0)), ayni = x !== undefined && z !== undefined && Math.abs(Math.abs(x) - Math.abs(z)) <= .01 * m + 1e-9, isr = ayni && m > 1e-9 && Math.sign(x) !== Math.sign(z)
      if (!ayni) fark = true
      console.log(`  ${k}: ${x === undefined ? 'yok' : O.sayi(x, 3)} | ${z === undefined ? 'yok' : O.sayi(z, 3)}  ${ayni ? (isr ? 'aynı büyüklük, işaret farklı (yön kabulünü kontrol et)' : 'aynı') : 'FARKLI'}`)
    }
    console.log(fark ? '\nFARKLI: şekle dön, iki modelin hangi veriyi farklı okuduğunu bul.' : '\nAYNI: iki bağımsız okuma birbirini destekliyor.')
    process.exitCode = fark ? 1 : 0
  } else if (komut === 'gom' && arg[2]) {
    const { s, sorun } = incele(arg[0]); if (sorun.length) throw Error(sorun.join('\n'))
    const t = readFileSync(arg[1], 'utf8'), k = /(<script type="application\/json" id="gomulu">)null(<\/script>)/
    if (!k.test(t)) throw Error('Şablonda sahne yeri bulunamadı.')
    writeFileSync(arg[2], t.replace(k, (_, a, b) => a + JSON.stringify(s).replace(/</g, '\\u003c') + b)); console.log('Yazıldı:', arg[2])
  } else { console.log(YARDIM); process.exitCode = 2 }
} catch (e) { console.error('HATA:', e instanceof SyntaxError ? 'JSON okunamadı: ' + e.message : e.message); process.exitCode = 1 }
