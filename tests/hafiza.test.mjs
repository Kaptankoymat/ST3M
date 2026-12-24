import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ilerlet, birlestir, parcalariAc, bosListe } from '../src/hafiza.mjs'
import { coz, denetle } from '../src/motor.mjs'

const yeni = id => ({ id, kullanilan: [], yeni: [{ id, ad: id, tur: 'model', ozet: '' }] })
const tekrar = (id, m) => ({ id, kullanilan: [m], yeni: [] })
const bak = (L, id) => L.aktif.find(e => e.id === id)?.asama ?? (L.arsiv.some(e => e.id === id) ? 'arsiv' : null)
const oyna = (...o) => o.reduce(ilerlet, bosListe())
const bosluk = (n, ek = 'b') => Array.from({ length: n }, (_, i) => tekrar(ek + i, 'yok'))

test('Yeni model 3 soru kalır, sonra arşive iner', () => {
  assert.equal(bak(oyna(yeni('a'), ...bosluk(3)), 'a'), 'yeni')
  assert.equal(bak(oyna(yeni('a'), ...bosluk(4)), 'a'), 'arsiv')
})
test('3 soru içinde kullanılırsa 10 soru daha kalır', () => {
  for (const n of [0, 1, 2]) assert.equal(bak(oyna(yeni('a'), ...bosluk(n), tekrar('t', 'a')), 'a'), 'sicak')
  assert.equal(bak(oyna(yeni('a'), tekrar('t', 'a'), ...bosluk(10)), 'a'), 'sicak')
  assert.equal(bak(oyna(yeni('a'), tekrar('t', 'a'), ...bosluk(11)), 'a'), 'arsiv')
})
test('10 soru içinde 2 kez daha kullanılırsa kalıcı olur', () => {
  assert.equal(bak(oyna(yeni('a'), tekrar('t1', 'a'), tekrar('t2', 'a')), 'a'), 'sicak')
  const L = oyna(yeni('a'), tekrar('t1', 'a'), ...bosluk(4), tekrar('t2', 'a'), ...bosluk(4, 'c'), tekrar('t3', 'a'))
  assert.equal(bak(L, 'a'), 'kalici'); assert.equal(bak(bosluk(50, 'd').reduce(ilerlet, L), 'a'), 'kalici')
})
test('Arşivden kullanılan geri döner; düzeltme yeni soru sayılmaz', () => {
  assert.equal(bak(oyna(yeni('a'), ...bosluk(8), tekrar('t', 'a')), 'a'), 'sicak')
  const L = oyna(yeni('a'), tekrar('t', 'a')); assert.deepEqual(ilerlet(ilerlet(L, tekrar('t', 'a')), tekrar('t', 'a')), L)
})
const kiris = JSON.parse(readFileSync(new URL('../ornekler/2-kiris.json', import.meta.url)))
test('Farklar eski modelin üstüne işlenir, eski metin taşınmaz', () => {
  const once = JSON.stringify(kiris), s = birlestir(kiris, { base: 'balkon-kirisi', id: 'k2', title: 'Yeni', points: { B: [8, 0] }, params: { P: 40, w: null }, loads: [{ id: 'Q', sil: true }], given: ['8 m'] })
  assert.equal(JSON.stringify(kiris), once); assert.equal(s.params.P.value, 40); assert.equal(s.params.P.max, 40); assert.equal(s.loads.length, 1); assert.deepEqual(s.given, ['8 m']); assert.equal(s.question, undefined)
  delete s.dims; assert.ok(Math.abs(coz(denetle(s)).scope['B.N'] - 10) < 1e-9)
})
test('Hazır ve özel parçalar açılır', () => {
  const s = { ...kiris, parts: { kutu: [{ box: [0, -.2], size: [.2, .2, .2] }] }, bodies: { kiris: { type: 'rigid', shape: [{ bar: ['A', 'B'] }, { part: 'motor', at: 'C', scale: .5 }, { part: 'kutu', at: [1, 0] }] } } }
  const q = parcalariAc(s).bodies.kiris.shape; assert.equal(q.length, 6); assert.ok(q[1].tube[0][0].includes('C.x')); assert.throws(() => parcalariAc({ ...s, parts: {} }), /kutu/)
})
test('Komut: iki soru üst üste, model ikincide taban olur', () => {
  const d = mkdtempSync(join(tmpdir(), 'statik-')), A = fileURLToPath(new URL('../dist/statik.mjs', import.meta.url)), calis = (...a) => execFileSync('node', [A, ...a], { encoding: 'utf8' })
  const w = (n, x) => { const f = join(d, n); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x)); return f }
  const s = { ...kiris, id: 'ilk-kiris', given: ['x'] }
  assert.match(calis('hazirla', w('1.json', s), d), /model\/ilk-kiris/)
  // Veritabanı aracının sarmalı çıktısı da okunabilmeli
  const L = w('db.txt', '<etiket>\n' + JSON.stringify({ data: JSON.parse(readFileSync(join(d, 'liste.json'))), id: 'kutuphane', version: 1 }) + '\n</etiket>')
  const o = calis('hazirla', w('2.json', { base: 'ilk-kiris', id: 'ikinci', title: 'İkinci', params: { P: 9 }, given: ['9 kN'] }), d, '--liste', L)
  assert.match(o, /AYNEN GELENLER/); assert.doesNotMatch(o, /model\/ikinci/)
  assert.equal(JSON.parse(readFileSync(join(d, 'liste.json'))).aktif.find(e => e.id === 'ilk-kiris').asama, 'sicak')
  assert.equal(JSON.parse(JSON.parse(readFileSync(join(d, 'belge.json'))).json).params.P.value, 9)
})
