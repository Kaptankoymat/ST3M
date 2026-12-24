import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coz, varsayilan, dogrula } from '../src/motor.mjs'
import * as D from '../src/deger.mjs'

const oku = f => JSON.parse(readFileSync(new URL('../ornekler/' + f, import.meta.url), 'utf8')), yakin = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`)
/** Bir ölçüyü ekrandaki gibi değiştirir. */
function olc(s, i, v) {
  const vals = coz(s).vals, d = s.dims[i], f = x => D.olcuBoyu(s, x, d), k = D.belirleyen(s, vals, f)
  const q = k ? s : D.kaymaUygula(s, [D.kaymaKur(s, vals, d, v)], vals), w = k ? { ...varsayilan(s), [k]: D.parametreBul(vals, k, f, v) } : varsayilan(s), r = coz(q, w)
  assert.ok(dogrula(q, r).ok); yakin(D.olcuBoyu(q, r.vals, q.dims[i]), v); return { k, q, r }
}
test('Yazılan sayı Türkçe ve İngilizce biçimde, birimle ve işlemle okunur', () => {
  for (const [t, v] of [['12,5', 12.5], ['12.5', 12.5], ['1.471,5', 1471.5], ['1.234.567', 1234567], ['300 N', 300], ['28*g', 28 * 9.81], ['−4', -4], ['0,5+0,25', .75]]) yakin(D.sayiOku(t, 'N'), v)
  for (const t of ['', 'abc', '1/0', '5 elma', 'constructor']) assert.throws(() => D.sayiOku(t, 'N'))
  for (const v of [1471.5, .05, -3, 12345.678]) yakin(D.sayiOku(D.yazilacak(v)), v)
})
test('Sürgüye bağlı ölçü sürgüyü, sabit ölçü noktaları değiştirir', () => {
  const v = oku('3-vinc.json'); assert.equal(olc(v, 0, 1.8).k, 'L')
  // Direk 2 m olunca C ile silindirin arası 0,9 m kalır: silindir kuvveti değişmez, ankastre momenti de
  const a = coz(v), { k, r } = olc(v, 1, 2); assert.equal(k, null); yakin(r.scope['AB.T'], a.scope['AB.T']); yakin(r.P.C[1] - r.P.B[1], .9); yakin(r.P.C[1] - r.P.D[1], 2)
  // Üçgen yük de kirişle uzar: 5 + 4·8/2
  const c = olc(oku('2-kiris.json'), 1, 8); yakin(c.r.scope['A.fy'] + c.r.scope['B.N'], 21)
  const kafes = olc(oku('4-kafes.json'), 3, 5); assert.equal(kafes.k, 'h')
})
test('Çözümden çıkan uzunluk yazılamaz', () => {
  const s = oku('1-yayli-lamba.json'), vals = coz(s).vals
  assert.equal(D.belirleyen(s, vals, x => D.olcuBoyu(s, x, { from: [0, 0], to: 'A' })), false); assert.equal(D.belirleyen(s, vals, x => D.aciDegeri(s, x, s.angles[0])), 'a')
})
test('Kayan nokta çizimini de götürür', () => {
  const s = { dim: 3, points: { A: [0, 0, 0], C: [0, .6, 0] }, bodies: { k: { type: 'rigid', shape: [{ box: [0, .3, 0], size: [.05, .6, .03] }, { cyl: [[0, .6, -.1], [0, .6, .1]] }, { cyl: [[0, 0, -.1], [0, 0, .1]] }] } }, connections: [{ id: 'A', type: 'fixed', at: 'A', a: 'k' }], loads: [{ body: 'k', at: 'C', force: [0, 0, 10] }], dims: [{ from: 'A', to: [0, .6, 0] }] }
  const q = D.kaymaUygula(s, [D.kaymaKur(s, {}, s.dims[0], .8)], {}), h = q.bodies.k.shape, r = coz(q)
  yakin(D.olcuBoyu(q, {}, q.dims[0]), .8); yakin(h[0].size[1], .8); yakin(r.P.C[1] - r.P.A[1], .8); yakin(Math.abs(r.scope['A.mx']), 8)
})
