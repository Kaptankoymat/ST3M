import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { topla } from '../src/hafiza.mjs'
import { taslak, buKadar } from '../src/taslak.mjs'
import { coz } from '../src/motor.mjs'

const kok = fileURLToPath(new URL('..', import.meta.url)), oku = f => JSON.parse(readFileSync(join(kok, 'ornekler', f), 'utf8'))
/** Skill'in yaptığı gibi üç bölüme ayırır. */
const bol = s => {
  const { points, bodies, dim, up, units, title, given, params, solve, parts, id, connections, scenery, ...son } = s
  return [{ dim, up, units, title, given, params, solve, parts, points, bodies }, { connections, scenery }, { ...son, son: true }].map((b, i) => JSON.parse(JSON.stringify({ ...(i ? {} : { id }), sira: i + 1, ...b })))
}
test('Bölümler toplanınca asıl sahne çıkar, geliş sırası önemsizdir', () => {
  for (const f of readdirSync(join(kok, 'ornekler'))) {
    const s = oku(f), t = topla(bol(s).reverse())
    assert.deepEqual(t, s, f); assert.deepEqual(coz(t).cevap.map(c => c.value), coz(s).cevap.map(c => c.value))
  }
})
test('Her ara aşama çizilebilir', () => {
  for (const f of readdirSync(join(kok, 'ornekler'))) {
    const B = bol(oku(f))
    for (let i = 1; i <= 3; i++) { const q = taslak(topla(B.slice(0, i))); assert.ok(q, f); for (let n = 0; n <= q.ogeler.length; n++) buKadar(q, q.ogeler.slice(0, n)) }
    const q = taslak(topla(B)), s = oku(f)
    assert.equal(q.s.connections.length, s.connections.length); assert.equal(q.s.loads.length, (s.loads ?? []).length); assert.equal(Object.keys(q.s.bodies).length, Object.keys(s.bodies).length)
  }
})
test('Eksik ya da bozuk öğe yalnız kendisi bekler', () => {
  assert.equal(taslak({}), null); assert.equal(taslak({ points: { A: ['L', 0] } }), null)
  const q = taslak({ dim: 2, points: { A: [0, 0], B: [1, 0], C: ['yok', 0] }, bodies: { k: { type: 'rigid', shape: [{ bar: ['A', 'B'] }, { bar: ['A', 'C'] }, { part: 'olmayan', at: 'A' }] }, z: 5 }, connections: [{ id: 'A', type: 'pin', at: 'A', a: 'k' }, { id: 'D', type: 'pin', at: 'D', a: 'k' }], loads: [{ body: 'k', at: 'B', force: [0, 'F'] }, { body: 'k', at: 'B', force: [0, -1] }] })
  assert.deepEqual([Object.keys(q.s.points), q.s.bodies.k.shape.length, q.s.connections.map(c => c.id), q.s.loads.length], [['A', 'B'], 1, ['A'], 1])
})
test('hazirla sayfadaki bölümlerin dosyasını okur, dosyadan gelen sahneyi tek bölüm yapar', () => {
  const d = mkdtempSync(join(tmpdir(), 'st3m-')), s = { ...oku('3-vinc.json'), id: 'deneme-vinci' }, f = join(d, 'sahne.txt'), kos = g => execFileSync('node', [join(kok, 'dist/statik.mjs'), 'hazirla', g, join(d, 'is')], { encoding: 'utf8' })
  writeFileSync(f, ['{"notice":"n","count":3}', ...bol(s).map(({ sira, ...b }) => JSON.stringify({ notice: 'n', id: String(sira), data: b, version: 1 }))].join('\n'))
  const c = kos(f); assert.match(c, /TAMAM: Atölye vinci/); assert.doesNotMatch(c, /SORUNUN SAYFASINA/); assert.equal(JSON.parse(readFileSync(join(d, 'is/tam-sahne.json'))).id, 'deneme-vinci')
  const g = join(d, 'fark.json'); writeFileSync(g, JSON.stringify({ base: 'balkon-kirisi', id: 'yeni-kiris', title: 'Yeni kiriş', params: { P: 20 } }))
  assert.match(kos(g), /sahne\/1 {2}←/); const b = JSON.parse(readFileSync(join(d, 'is/bolum.json'))); assert.equal(b.son, true); assert.equal(b.params.P.value, 20)
})
