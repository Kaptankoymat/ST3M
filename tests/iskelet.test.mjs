import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { coz, denetle, len, sub, cismi } from '../src/motor.mjs'
import { parcalariAc } from '../src/hafiza.mjs'
import { iskelet, binerMi } from '../src/iskelet.mjs'

const kok = new URL('../ornekler/', import.meta.url), ac = f => { const s = parcalariAc(denetle(JSON.parse(readFileSync(new URL(f, kok), 'utf8')))); return [s, coz(s)] }
const uzak = (p, [a, b]) => { const d = sub(b, a), t = Math.max(0, Math.min(1, sub(p, a).reduce((x, y, i) => x + y * d[i], 0) / d.reduce((x, y) => x + y * y, 0))); return len(sub(p, a.map((x, i) => x + t * d[i]))) }
test('Her kuvvet noktası çizginin ya da dairenin üstündedir', () => {
  for (const f of readdirSync(kok)) { const [s, r] = ac(f)
    for (const b of Object.keys(s.bodies)) { const q = iskelet(s, r, b); if (q.nokta.length < 2) continue
      for (const p of q.nokta) assert.ok(q.cizgi.some(c => uzak(p, c) < .02) || q.daire.some(d => len(sub(p, d.c)) < d.r * 1.02) || q.cizgi.length > 3, `${f} ${b}`) } }
})
test('Vinç kolu tek çizgidir, asılı motor ve kanca çizilmez', () => {
  const [s, r] = ac('3-vinc.json'), q = iskelet(s, r, 'kol'); assert.equal(q.cizgi.length, 1)
  assert.deepEqual(q.cizgi[0].map(p => p.map(x => +x.toFixed(6))).sort((a, b) => a[0] - b[0]), [[-1.4, 1.6, 0], [0, 1.6, 0]])
})
test('Çizimi olmayan parça noktalarını birleştirir, makara daire olur, "line" elle belirler', () => {
  const s = { dim: 2, points: { A: [0, 0], B: [2, 0], C: [2, 1] }, bodies: { k: 'rigid', m: { type: 'rigid', shape: [{ disk: 'A', r: 1 }] } }, connections: [{ id: 'A', type: 'fixed', at: 'A', a: 'k' }, { id: 'M', type: 'fixed', at: 'A', a: 'm' }], loads: [{ body: 'k', at: 'B', force: [0, -1] }, { body: 'k', at: 'C', force: [1, 0] }, { body: 'm', at: [1, 0], force: [0, -1] }] }
  assert.equal(iskelet(s, coz(s), 'k').cizgi.length, 2); assert.equal(iskelet(s, coz(s), 'm').daire[0].r, 1)
  s.bodies.k = { type: 'rigid', line: [['A', 'C', 'B']] }; assert.deepEqual(iskelet(s, coz(s), 'k').cizgi, [[[0, 0, 0], [2, 1, 0]], [[2, 1, 0], [2, 0, 0]]]); assert.equal(cismi(s, 'k').type, 'rigid')
})
test('Ok, çizginin üstüne binip binmediğini bilir', () => {
  const c = [[[0, 0, 0], [2, 0, 0]]]; assert.equal(binerMi(c, [0, 0, 0], [-1, 0, 0]), false); assert.equal(binerMi(c, [0, 0, 0], [1, 0, 0]), true); assert.equal(binerMi(c, [1, 0, 0], [0, 1, 0]), false)
})
