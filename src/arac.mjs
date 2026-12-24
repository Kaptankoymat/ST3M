// Komut satırı: sahneyi denetler, çözer, iki modeli karşılaştırır ve yayına hazırlar.
import { readFileSync, writeFileSync } from 'node:fs'
import { coz, denetle, dogrula, varsayilan, duyarlilik, diyagram } from './motor.mjs'
import * as O from './ogren.mjs'

const [, , komut, ...arg] = process.argv
const oku = f => JSON.parse(readFileSync(f, 'utf8'))
const YARDIM = `Kullanım:
  node statik.mjs kontrol sahne.json            Denetle, çöz, çözüm yolunu yaz
  node statik.mjs karsilastir a.json b.json     Bağımsız iki modelin cevaplarını karşılaştır
  node statik.mjs belge sahne.json cikti.json [foto-adresi]   Uygulamanın veritabanı belgesini hazırla
  node statik.mjs gom sahne.json sablon.html cikti.html       Sahneyi tek dosyalık sayfaya göm`

function incele(f) {
  const s = denetle(oku(f)), r = coz(s), sorun = [], not = []
  if (r.belirsiz.length) sorun.push(`Tek çözüm yok: ${r.belirsiz.join(', ')} belirlenemiyor. Fazla mesnet ya da eksik mafsal olabilir.`)
  if (!dogrula(s, r).ok) sorun.push('Bağımsız denge kontrolü tutmadı.')
  sorun.push(...r.uyari)
  if (!s.ask?.length) sorun.push('"ask" boş: sorunun istediği büyüklükleri ekle.')
  if (!s.question) not.push('"question" yok: soruyu kendi cümlelerinle yaz.')
  if (!s.given?.length) not.push('"given" yok: öğrenci okuduğun verileri göremez.')
  if (!s.predict?.length) not.push('"predict" yok: tahmin adımı boş kalır.')
  if (!Object.values(s.params ?? {}).some(p => typeof p === 'object' && p.min !== undefined)) not.push('Sürgülü "params" yok: Keşfet ve Kendin çöz adımları zayıf kalır.')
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

try {
  if (komut === 'kontrol' && arg[0]) {
    const { s, r, sorun, not } = incele(arg[0]), b = s.units?.force ?? 'N'
    console.log(`${s.title ?? arg[0]}: ${r.denklem} denklem, ${r.unknowns.length} bilinmeyen\n\nCEVAPLAR`)
    for (const q of r.cevap) console.log(`  ${q.name} = ${O.sayi(q.value, 4)} ${q.unit ?? ''}`)
    console.log(`\nBÜTÜN BİLİNMEYENLER (${b})`)
    for (const u of r.unknowns) console.log(`  ${u.key.padEnd(10)} ${O.etiket(u).padEnd(8)} ${O.sayi(u.value, 3)}`)
    if (!r.belirsiz.length) { console.log('\nÇÖZÜM YOLU'); const T = []; for (const a of O.yol(s, r).adim) { const bil = O.bilinenler(r, T); T.push(a.t); console.log(`  ${O.cisimAdi(s, a.k)}, ${O.denklemAdi(s, a.eq, a.nokta)}:  ${O.yazi(a.t, bil)}   ${a.bulunan.length ? a.bulunan.map(k => O.etiket(r.unknowns.find(u => u.key === k)) + ' = ' + O.sayi(r.scope[k])).join(', ') : '(sonraki denklemle birlikte çözülür)'}`) }
      const bos = r.denklem - r.unknowns.length; if (bos > 0) console.log(`  Not: ${bos} denklem fazladan; düzeneğin yüklenmeyen bir hareket serbestliği var (ör. kendi ekseninde dönme).`) }
    for (const d of s.diagrams ?? []) { const q = diyagram(s, r, d), m = q.pts.reduce((a, p) => Math.abs(p.M) > Math.abs(a.M) ? p : a); console.log(`\nDİYAGRAM ${d.body}: |M| en büyük ${O.sayi(Math.abs(m.M), 3)}, x = ${O.sayi(m.x, 3)}`) }
    for (const p of s.predict ?? []) console.log(`\nTAHMİN "${p.text}" → ${duyarlilik(s, p.param, p.ask)}`)
    if (not.length) console.log('\nNOTLAR\n  ' + not.join('\n  '))
    console.log(sorun.length ? '\nSORUN VAR\n  ' + sorun.join('\n  ') : '\nTAMAM: denge sağlanıyor ve çözüm tek. Bu, şeklin doğru okunduğunu kanıtlamaz.')
    process.exitCode = sorun.length ? 1 : 0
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
  } else if (komut === 'belge' && arg[1]) {
    const { s, sorun } = incele(arg[0]); if (sorun.length) throw Error(sorun.join('\n'))
    if (arg[2]) s.image = arg[2]
    writeFileSync(arg[1], JSON.stringify({ title: s.title ?? 'Adsız soru', json: JSON.stringify(s) }))
    console.log('Yazıldı:', arg[1])
  } else if (komut === 'gom' && arg[2]) {
    const { s, sorun } = incele(arg[0]); if (sorun.length) throw Error(sorun.join('\n'))
    const t = readFileSync(arg[1], 'utf8'), k = /(<script type="application\/json" id="gomulu">)null(<\/script>)/
    if (!k.test(t)) throw Error('Şablonda sahne yeri bulunamadı.')
    writeFileSync(arg[2], t.replace(k, (_, a, b) => a + JSON.stringify(s).replace(/</g, '\\u003c') + b)); console.log('Yazıldı:', arg[2])
  } else { console.log(YARDIM); process.exitCode = 2 }
} catch (e) { console.error('HATA:', e instanceof SyntaxError ? 'JSON okunamadı: ' + e.message : e.message); process.exitCode = 1 }
