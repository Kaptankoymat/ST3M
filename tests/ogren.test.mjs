import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { coz, denetle } from '../src/motor.mjs'
import * as O from '../src/ogren.mjs'
const d = new URL('../ornekler/', import.meta.url)
for (const f of readdirSync(d)) test(f, () => {
  const s = denetle(JSON.parse(readFileSync(new URL(f, d)))), r = coz(s)
  const y = O.yol(s, r)
  assert.ok(y.tamam, 'çözüm yolu hedefe ulaşmalı'); assert.ok(y.adim.length <= 6)
  const b = O.bilinenler(r, y.adim.map(a => a.t))
  for (const k of y.hedef) assert.ok(Math.abs(b[k] - r.scope[k]) < 1e-6 * Math.max(1, Math.abs(b[k])), k)
  for (const k of O.incelenecek(s)) {
    const R = O.satirlar(s, r, k), ok = Object.fromEntries(R.map(x => [x.id, x.dogru]))
    assert.ok(O.serbestCisimDenetle(s, r, k, ok).ok)
    for (const x of R) for (const c of O.secenekler(s, x)) if (c !== x.dogru) {
      const q = O.serbestCisimDenetle(s, r, k, { ...ok, [x.id]: c })
      assert.equal(q.ok, false); assert.equal(q.mesaj.length, 1); assert.ok(q.mesaj[0].metin.length > 15)
    }
  }
})
test('Eksik yay, lambayı sola kaydırır', () => {
  const s = JSON.parse(readFileSync(new URL('1-yayli-lamba.json', d))), r = coz(s)
  const q = O.serbestCisimDenetle(s, r, 'halka', { AC: 'eksen', AB: 'yok', W: 'yuk' })
  assert.ok(q.kayma.F[0] < 0 && Math.abs(q.kayma.F[1]) < 1e-9)
})
test('Kesim yöntemi: grup içi kuvvetler görünmez', () => {
  const s = JSON.parse(readFileSync(new URL('4-kafes.json', d))), r = coz(s)
  const t = O.terimler(s, r, 'sol', { k: 'F', i: 1 }).map(x => x.key)
  assert.ok(t.includes('FC.T') && !t.includes('AF.T') && !t.includes('BF.T'))
})
test('Sayı okuma: ekranda görünen biçim de kabul edilir', () => {
  for (const [y, v] of [['4.905', 4905], ['4905', 4905], ['4.905,00', 4905], ['4905 N', 4905], ['−12,5', -12.5], ['1.324', 1.324], ['1,3243 m', 1.3243], ['4,905.0', 4905]]) assert.ok(O.sayiOku(y).includes(v), y)
  assert.deepEqual(O.sayiOku('bilmem'), [])
})
