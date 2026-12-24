import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { coz, dogrula, denetle, diyagram } from '../src/motor.mjs'
import * as O from '../src/anlat.mjs'
import { hesapla } from '../src/ifade.mjs'
const near = (a, b, t = .006) => assert.ok(Math.abs(Math.abs(a) - Math.abs(b)) <= Math.max(t * Math.abs(b), 1e-6), `${a} ≠ ${b}`)
const dir = new URL('./dersnotu/', import.meta.url)

test('İfadeler: öncelik, derece, hatalar', () => {
  assert.equal(hesapla('2+3*4^2/2'), 26)
  assert.equal(hesapla('-2^2'), -4)
  near(hesapla('L*cos(a)', { L: 2, a: 60 }), 1)
  for (const x of ['2+', '2 3', 'yok', 'constructor(1)', 'a.b', '1/0']) assert.throws(() => hesapla(x, {}), undefined, x)
})
if (existsSync(dir)) {
  const key = JSON.parse(readFileSync(new URL('cevaplar.json', dir)))
  for (const f of readdirSync(dir).filter(f => /^S.*json$/.test(f))) test('Ders notu ' + f.slice(1, -5).replace('_', '.'), () => {
    const s = denetle(JSON.parse(readFileSync(new URL(f, dir)))), r = coz(s)
    assert.ok(dogrula(s, r).ok); assert.deepEqual(r.belirsiz, [])
    for (const [n, v] of Object.entries(key[f.slice(0, -5)])) near(r.cevap.find(q => q.name === n).value, v)
  })
}
const kiris = (loads, extra = {}) => ({ dim: 2, points: { A: [0, 0], B: [9, 0], C: [4, 0] }, bodies: { k: 'rigid' }, connections: [{ id: 'A', type: 'pin', at: 'A', a: 'k' }, { id: 'B', type: 'roller', at: 'B', a: 'k', normal: [0, 1] }], loads, diagrams: [{ body: 'k', from: 'A', to: 'B' }], ...extra })
test('Üçgen yayılı yükte en büyük moment formülle aynı', () => {
  const s = denetle(kiris([{ body: 'k', from: 'A', to: 'B', w0: 0, w1: 6, dir: [0, -1] }])), d = diyagram(s, coz(s), s.diagrams[0])
  const m = d.pts.reduce((a, b) => b.M > a.M ? b : a)
  near(m.x, 27 ** .5, 1e-5); near(m.M, 9 * 27 ** .5 - 27 ** 1.5 / 9, 1e-6)
  near(d.at(9 - 1e-9).M, 0); near(d.at(0).V, 0)
  // Yük ters sırayla tarif edilince sonuç değişmemeli
  const t = kiris([{ body: 'k', from: 'B', to: 'A', w0: 6, w1: 0, dir: [0, -1] }]), e = diyagram(t, coz(t), t.diagrams[0])
  for (const x of [1, 4, 8]) near(d.at(x).M, e.at(x).M, 1e-9)
})
test('Moment yükü diyagramda sıçrama yapar', () => {
  const s = kiris([{ body: 'k', at: 'C', moment: 90 }]), d = diyagram(s, coz(s), s.diagrams[0])
  near(d.at(4 + 1e-3).M - d.at(4 - 1e-3).M, -90, 1e-3); assert.ok(Math.abs(d.at(8.9999).M) < .01)
})
test('Bilinmeyen geometri: kosinus teoremiyle aynı', () => {
  const s = { dim: 2, points: { B: [0, 0], C: [6, 0], A: ['6-x', '-s'] }, bodies: { A: 'particle' }, solve: { params: { x: { guess: 2.5 }, s: { guess: 2 } }, conditions: ['AB.T = 4*g', 'AC.T = 6*g'] }, connections: [{ id: 'AB', type: 'cable', from: 'A', to: 'B', a: 'A' }, { id: 'AC', type: 'cable', from: 'A', to: 'C', a: 'A' }], loads: [{ body: 'A', at: 'A', force: [0, -80] }] }
  const r = coz(denetle(s)); near(r.vals.x, 2.0977865625, 1e-6); near(r.vals.s, 3.9658836455, 1e-6)
})
test('Hatalı sahneler anlaşılır biçimde reddedilir', () => {
  const s = kiris([{ body: 'k', at: 'C', force: [0, -10] }])
  assert.throws(() => denetle({ ...s, dim: 4 }), /dim/); assert.throws(() => denetle({ ...s, up: 'q' }), /up/)
  assert.throws(() => denetle({ ...s, connections: [{ id: 'A', type: 'pin', at: 'Z', a: 'k' }] }), /Z/)
  assert.throws(() => coz({ ...s, connections: [s.connections[0]] }), /dengede/)
  const iki = { ...s, connections: [s.connections[0], { id: 'B', type: 'pin', at: 'B', a: 'k' }] }
  assert.deepEqual(coz(iki).belirsiz.sort(), ['A.fx', 'B.fx'])
  const ters = kiris([{ body: 'k', at: 'C', force: [0, 10] }]); assert.match(coz(ters).uyari[0], /çekemez/)
})
const d = new URL('../ornekler/', import.meta.url)
for (const f of readdirSync(d)) test('Örnek ' + f, () => {
  const s = denetle(JSON.parse(readFileSync(new URL(f, d)))), r = coz(s)
  assert.ok(dogrula(s, r).ok); assert.deepEqual(r.belirsiz, []); assert.deepEqual(r.uyari, [])
  const y = O.yol(s, r); assert.ok(y.tamam && y.adim.length <= 7)
  const b = O.bilinenler(r, y.adim.map(a => a.t)); for (const k of y.hedef) near(b[k], r.scope[k], 1e-6)
  // Ekrandaki her serbest cisim kendi içinde dengede olmalı
  for (const k of O.secilebilir(s)) for (const i of [0, 1]) { const t = O.terimler(s, r, k, { k: 'F', i }), T = t.reduce((a, x) => a + x.kat * (x.known ? 1 : r.scope[x.key]), 0); assert.ok(Math.abs(T) < 1e-6 * Math.max(1, ...t.map(x => x.buyuk * Math.abs(x.known ? 1 : r.scope[x.key]))), k) }
})
test('Kesim yöntemi: grup içi kuvvetler görünmez', () => {
  const s = JSON.parse(readFileSync(new URL('4-kafes.json', d))), r = coz(s), t = O.terimler(s, r, 'sol', { k: 'F', i: 1 }).map(x => x.key)
  assert.ok(t.includes('FC.T') && !t.includes('AF.T'))
})
