// Statik çözücü: rijit cisimler, bağlantılar ve yüklerden 2B/3B denge.
import { hesapla, degiskenler } from './ifade.mjs'

export const G = 9.81
const AX = ['x', 'y', 'z']
const E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = a => Math.hypot(...a)
const O = [0, 0, 0]
function fail(m) { throw Error(m) }
function need(c, m) { if (!c) fail(m) }
const unit = (a, m) => { const l = len(a); need(l > 1e-12, m); return mul(a, 1 / l) }

export const cismi = (s, b) => typeof s.bodies[b] === 'string' ? { type: s.bodies[b] } : s.bodies[b]

/** Sahnenin yapısını denetler. Hata varsa anlaşılır bir mesajla durur. */
export function denetle(s) {
  need(s && typeof s === 'object', 'Sahne bir JSON nesnesi olmalı.')
  need(s.dim === 2 || s.dim === 3, '"dim" 2 veya 3 olmalı.')
  need(s.points && Object.keys(s.points).length, '"points" boş.')
  need(s.bodies && Object.keys(s.bodies).length, '"bodies" boş.')
  need(Array.isArray(s.connections) && s.connections.length, '"connections" boş.')
  need(Object.keys(s.points).length <= 120 && s.connections.length <= 150, 'Sahne çok büyük.')
  for (const [k, p] of Object.entries(s.points))
    need(Array.isArray(p) && (p.length === s.dim || p.length === 3), `${k} noktasında ${s.dim} koordinat olmalı.`)
  for (const b of Object.keys(s.bodies))
    need(['rigid', 'particle'].includes(cismi(s, b)?.type), `${b} cismi "rigid" veya "particle" olmalı.`)
  const point = (p, w) => need(Array.isArray(p) || Object.hasOwn(s.points, p), `${w}: "${p}" noktası tanımlı değil.`)
  const body = (b, w, ground = true) => need((ground && (b === undefined || b === 'ground')) || Object.hasOwn(s.bodies, b), `${w}: "${b}" cismi tanımlı değil.`)
  const ids = new Set()
  for (const c of s.connections) {
    const w = `${c.id ?? '?'} bağlantısı`
    need(typeof c.id === 'string' && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(c.id), `Bağlantı kimliği yalnız harf, rakam ve _ içermeli: "${c.id}".`)
    need(!ids.has(c.id), `${c.id} kimliği iki kez kullanılmış.`)
    ids.add(c.id)
    if (c.type === 'rope') {
      need(Array.isArray(c.pulls) && c.pulls.length, `${w}: "pulls" boş.`)
      for (const p of c.pulls) { body(p.body, w); point(p.at, w); if ('toward' in p) point(p.toward, w); else need(Array.isArray(p.dir), `${w}: her çekişte "toward" veya "dir" olmalı.`) }
      continue
    }
    need(['pin', 'fixed', 'bearing', 'roller', 'link', 'cable', 'force', 'moment'].includes(c.type), `${w}: "${c.type}" tipi yok.`)
    body(c.a, w, false); body(c.b, w)
    if (c.type === 'link' || c.type === 'cable') { point(c.from, w); point(c.to, w) } else if (c.type !== 'moment') point(c.at, w)
    if (c.type === 'roller') need(Array.isArray(c.normal), `${w}: "normal" eksik.`)
    if (c.type === 'bearing') need(s.dim === 3 && Array.isArray(c.axis), `${w}: yatak yalnız 3B'de ve "axis" ile kullanılır.`)
    if (c.type === 'force') need(Array.isArray(c.dir), `${w}: "dir" eksik.`)
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const w = `${l.name ?? i + 1 + '. yük'}`
    body(l.body, w, false)
    if ('w0' in l || 'w1' in l) { need('w0' in l && 'w1' in l && Array.isArray(l.dir), `${w}: yayılı yükte w0, w1 ve dir olmalı.`); point(l.from, w); point(l.to, w) }
    else if ('moment' in l) { if (l.at !== undefined) point(l.at, w) }
    else { need(Array.isArray(l.force), `${w}: "force", "moment" veya yayılı yük bilgisi olmalı.`); point(l.at, w) }
  }
  for (const q of s.ask ?? []) need(q.expr !== undefined || ids.has(q.of), `Sorulan "${q.name}" bir bağlantıya bağlı değil.`)
  for (const [k, g] of Object.entries(s.groups ?? {})) { need(Array.isArray(g.bodies) && g.bodies.length, `${k} grubunda "bodies" yok.`); g.bodies.forEach(b => body(b, `${k} grubu`, false)); need(!Object.hasOwn(s.bodies, k), `${k} hem cisim hem grup adı.`) }
  for (const f of s.fbd ?? []) need(f === '*' || Object.hasOwn(s.bodies, f) || Object.hasOwn(s.groups ?? {}, f), `"fbd" içindeki "${f}" tanımlı değil.`)
  for (const q of s.predict ?? []) { need(Object.hasOwn(s.params ?? {}, q.param), `Tahmin sorusundaki "${q.param}" parametresi yok.`); need((s.ask ?? []).some(a => a.name === q.ask), `Tahmin sorusundaki "${q.ask}" sorulanlar arasında yok.`) }
  for (const d of s.diagrams ?? []) { need(s.dim === 2, 'N-V-M diyagramı yalnız 2B sahnelerde var.'); body(d.body, 'Diyagram', false); point(d.from, 'Diyagram'); point(d.to, 'Diyagram') }
  return s
}

/** Sürgü değerlerinin başlangıcı. */
export function varsayilan(s) {
  const v = {}
  for (const [k, p] of Object.entries(s.params ?? {})) v[k] = typeof p === 'object' ? +p.value : +p
  return v
}

/** Denklem takımını kurar. Her terim, cisme etkiyen kuvvet ve momenttir. */
function kur(s, vals) {
  const sc = { g: G, ...vals }
  const num = x => hesapla(x, sc)
  const vec = a => [num(a[0] ?? 0), num(a[1] ?? 0), num(a[2] ?? 0)]
  const P = Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, vec(p)]))
  const pos = p => Array.isArray(p) ? vec(p) : P[p]
  const unknowns = [], knowns = []
  const D = s.dim, M = D === 2 ? [2] : [0, 1, 2]
  const pair = (c, r, F, Mo) => {
    const out = [{ body: c.a, r, F, M: Mo }]
    if (c.b && c.b !== 'ground') out.push({ body: c.b, r, F: F && mul(F, -1), M: Mo && mul(Mo, -1) })
    return out
  }
  for (const c of s.connections) {
    const un = (comp, parts) => unknowns.push({ key: c.id + '.' + comp, con: c, comp, parts })
    if (c.type === 'pin' || c.type === 'fixed' || c.type === 'bearing') {
      let dirs = AX.slice(0, D).map((_, k) => k)
      if (c.type === 'bearing') {
        const u = unit(vec(c.axis), `${c.id}: eksen sıfır.`), k = u.findIndex(x => Math.abs(x) > .999)
        need(k >= 0, `${c.id}: yatak ekseni x, y veya z olmalı.`)
        dirs = dirs.filter(d => d !== k)
      }
      for (const k of dirs) un('f' + AX[k], pair(c, pos(c.at), E[k]))
      if (c.type === 'fixed') for (const k of M) un('m' + AX[k], pair(c, pos(c.at), null, E[k]))
    } else if (c.type === 'roller') un('N', pair(c, pos(c.at), unit(vec(c.normal), `${c.id}: normal sıfır.`)))
    else if (c.type === 'link' || c.type === 'cable') {
      const p = pos(c.from), q = pos(c.to), u = unit(sub(q, p), `${c.id}: iki ucu aynı noktada.`)
      const parts = [{ body: c.a, r: p, F: u }]
      if (c.b && c.b !== 'ground') parts.push({ body: c.b, r: q, F: mul(u, -1) })
      un('T', parts)
    } else if (c.type === 'rope') un('T', c.pulls.filter(p => p.body && p.body !== 'ground').map(p => {
      const r = pos(p.at)
      return { body: p.body, r, F: unit('toward' in p ? sub(pos(p.toward), r) : vec(p.dir), `${c.id}: ip yönü sıfır.`) }
    }))
    else if (c.type === 'force') un('F', [{ body: c.a, r: pos(c.at), F: unit(vec(c.dir), `${c.id}: yön sıfır.`) }])
    else if (c.type === 'moment') un('M', [{ body: c.a, r: c.at ? pos(c.at) : O, M: unit(vec(c.dir ?? E[2]), `${c.id}: yön sıfır.`) }])
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const id = l.id ?? 'yuk' + (i + 1), base = { id, load: l }
    if ('w0' in l) {
      const p = pos(l.from), q = pos(l.to), L = len(sub(q, p)), a = num(l.w0), b = num(l.w1), u = unit(vec(l.dir), `${id}: yön sıfır.`)
      const R = (a + b) / 2 * L, t = Math.abs(a + b) < 1e-12 ? .5 : (a + 2 * b) / (3 * (a + b))
      knowns.push({ ...base, spread: { p, q, a, b, u }, parts: [{ body: l.body, r: add(p, mul(sub(q, p), t)), F: mul(u, R) }] })
    } else if ('moment' in l) {
      const m = Array.isArray(l.moment) ? vec(l.moment) : [0, 0, num(l.moment)]
      knowns.push({ ...base, parts: [{ body: l.body, r: l.at !== undefined ? pos(l.at) : null, M: m }] })
    } else knowns.push({ ...base, parts: [{ body: l.body, r: pos(l.at), F: vec(l.force) }] })
  }
  return { P, unknowns, knowns, sc }
}

/** Bir terimin verilen denklemdeki katsayısı. eq: {k:'F'|'M', i:0..2, o:[x,y,z]} */
export const katsayi = (t, eq) => eq.k === 'F' ? (t.F ? t.F[eq.i] : 0)
  : (t.F ? cross(sub(t.r, eq.o), t.F)[eq.i] : 0) + (t.M ? t.M[eq.i] : 0)

export function cisimDenklemleri(s, b, o) {
  const F = AX.slice(0, s.dim).map((_, i) => ({ k: 'F', i }))
  return !Array.isArray(b) && cismi(s, b).type === 'particle' ? F : F.concat((s.dim === 2 ? [2] : [0, 1, 2]).map(i => ({ k: 'M', i, o })))
}

/** Tam pivotlu eleme. Fazla ama tutarlı denklemleri kabul eder; hangi bilinmeyenin tek olduğunu söyler. */
export function indirge(rows, rhs, m) {
  const A = rows.map((r, i) => [...r, rhs[i]]), n = A.length
  const big = Math.max(1e-300, ...rows.flat().map(Math.abs)), tol = big * 1e-9
  const free = new Set(Array.from({ length: m }, (_, j) => j)), piv = []
  let r = 0
  while (r < n && free.size) {
    let best = tol, bi = -1, bj = -1
    for (let i = r; i < n; i++) for (const j of free) if (Math.abs(A[i][j]) > best) { best = Math.abs(A[i][j]); bi = i; bj = j }
    if (bi < 0) break
    ;[A[r], A[bi]] = [A[bi], A[r]]
    const p = A[r][bj]
    for (let j = 0; j <= m; j++) A[r][j] /= p
    for (let i = 0; i < n; i++) if (i !== r && A[i][bj]) { const f = A[i][bj]; for (let j = 0; j <= m; j++) A[i][j] -= f * A[r][j] }
    piv.push(bj); free.delete(bj); r++
  }
  const x = Array(m).fill(0), tek = Array(m).fill(false)
  piv.forEach((j, i) => { x[j] = A[i][m]; tek[j] = [...free].every(k => Math.abs(A[i][k]) < 1e-7) })
  const artik = Math.max(0, ...A.slice(r).map(a => Math.abs(a[m])))
  return { x, tek, rank: r, artik }
}

function cozSabit(s, vals) {
  const sys = kur(s, vals), { unknowns: U, knowns: K, P } = sys, m = U.length
  const boy = Math.max(1e-9, ...Object.values(P).map(p => len(sub(p, Object.values(P)[0]))))
  const rows = [], rhs = []
  for (const b of Object.keys(s.bodies)) for (const eq of cisimDenklemleri(s, b, O)) {
    const k = eq.k === 'M' ? 1 / boy : 1, sum = ps => ps.reduce((a, t) => a + (t.body === b ? katsayi(t, eq) : 0), 0)
    rows.push(U.map(u => sum(u.parts) * k * (u.comp[0].toLowerCase() === 'm' ? boy : 1)))
    rhs.push(-K.reduce((a, l) => a + sum(l.parts), 0) * k)
  }
  const { x, tek, rank, artik } = indirge(rows, rhs, m)
  U.forEach((u, i) => { u.value = x[i] * (u.comp[0].toLowerCase() === 'm' ? boy : 1); if (Math.abs(u.value) < 1e-10) u.value = 0; u.tek = tek[i] })
  const olcek = Math.max(1e-9, ...rhs.map(Math.abs))
  return { ...sys, rank, denklem: rows.length, dengede: artik <= olcek * 1e-7, artik, vals }
}

function kapsam(s, r) {
  const sc = { ...r.sc }
  for (const [k, p] of Object.entries(r.P)) AX.forEach((a, i) => { sc[k + '.' + a] = p[i] })
  const top = {}
  for (const u of r.unknowns) { sc[u.key] = u.value; if (u.comp[0] === 'f') top[u.con.id] = Math.hypot(top[u.con.id] ?? 0, u.value) }
  for (const k in top) sc[k + '.mag'] = top[k]
  return sc
}

/** Bilinmeyen geometriyi (s.solve) de bularak sahneyi çözer. */
export function coz(s, vals = varsayilan(s)) {
  const G0 = s.solve
  let v = { ...vals }, r
  if (G0) {
    const ks = Object.keys(G0.params), eqs = G0.conditions.map(c => {
      const [l, h, x] = c.split('=')
      need(h !== undefined && x === undefined, `"${c}" koşulu "sol = sağ" biçiminde olmalı.`)
      return [l, h]
    })
    need(ks.length === eqs.length, 'Aranan geometri sayısı ile koşul sayısı eşit olmalı.')
    const f = X => { const q = cozSabit(s, { ...vals, ...Object.fromEntries(ks.map((k, i) => [k, X[i]])) }), sc = kapsam(s, q); return eqs.map(([l, h]) => { const a = hesapla(l, sc), b = hesapla(h, sc); return (a - b) / Math.max(1e-6, Math.abs(a), Math.abs(b)) }) }
    let X = ks.map(k => hesapla(G0.params[k].guess ?? G0.params[k], { g: G, ...vals })), F = f(X)
    const nrm = a => Math.hypot(...a)
    for (let it = 0; it < 60 && nrm(F) > 1e-11; it++) {
      const J = F.map(() => [])
      X.forEach((x, j) => { const h = 1e-6 * Math.max(1, Math.abs(x)), Y = X.slice(); Y[j] += h; f(Y).forEach((y, i) => { J[i][j] = (y - F[i]) / h }) })
      const d = indirge(J, F.map(y => -y), ks.length).x
      let t = 1, done = false
      while (t > 1e-5) {
        try { const Y = X.map((x, j) => x + t * d[j]), H = f(Y); if (nrm(H) < nrm(F)) { X = Y; F = H; done = true; break } } catch { /* daha küçük adım dene */ }
        t /= 2
      }
      if (!done) break
    }
    need(nrm(F) < 1e-7, 'Bu değerlerle istenen koşulu sağlayan bir konum bulunamadı.')
    ks.forEach((k, i) => { v[k] = X[i] })
  }
  r = cozSabit(s, v)
  r.vals = v
  r.belirsiz = r.unknowns.filter(u => !u.tek).map(u => u.key)
  need(r.dengede, 'Bu düzenek verilen yüklerle dengede kalamıyor. Eksik bir mesnet veya yanlış bir yön olabilir.')
  r.scope = kapsam(s, r)
  for (const l of G0 ? Object.entries(G0.params) : []) {
    const [k, p] = l
    if (typeof p === 'object') need((p.min === undefined || v[k] >= p.min - 1e-9) && (p.max === undefined || v[k] <= p.max + 1e-9), p.message ?? `${p.label ?? k} fiziksel sınırların dışında kaldı.`)
  }
  for (const c of s.limits ?? []) need(hesapla(c.expr, r.scope) >= -1e-9, c.message ?? 'Bu değerler geometriye uymuyor.')
  r.cevap = (s.ask ?? []).map(q => ({ ...q, value: q.expr !== undefined ? hesapla(q.expr, r.scope) : r.scope[q.of + '.' + (q.comp ?? 'T')], refs: q.expr !== undefined ? degiskenler(q.expr) : [q.of + '.' + (q.comp ?? 'T')] }))
  for (const q of r.cevap) need(Number.isFinite(q.value), `Sorulan "${q.name}" hesaplanamadı. "comp" alanını kontrol et.`)
  r.uyari = []
  for (const u of r.unknowns) {
    if ((u.con.type === 'cable' || u.con.type === 'rope') && u.value < -1e-6) r.uyari.push(`${u.con.name ?? u.con.id}: kablo itemez, bu değerlerle gevşer.`)
    if (u.con.type === 'roller' && !u.con.bothSides && u.value < -1e-6) r.uyari.push(`${u.con.name ?? u.con.id}: yüzey cismi çekemez, temas kopar.`)
  }
  return r
}

/** Cisme (veya cisim grubuna) etkiyen her şey, değerleriyle. Grup içindeki etki-tepki çiftleri birbirini götürür. */
export function etkiler(r, b) {
  const set = Array.isArray(b) ? b : [b], out = []
  for (const u of r.unknowns) {
    const ps = u.parts.filter(t => set.includes(t.body))
    if (ps.length > 1) {
      const F = ps.reduce((a, t) => t.F ? add(a, t.F) : a, O), M = ps.reduce((a, t) => add(a, add(t.F ? cross(t.r, t.F) : O, t.M ?? O)), O)
      if (len(F) < 1e-9 && len(M) < 1e-9) continue
    }
    ps.forEach((t, i) => out.push({ key: u.key, u, con: u.con, comp: u.comp, t, n: i, value: u.value }))
  }
  for (const l of r.knowns) for (const t of l.parts) if (set.includes(t.body)) out.push({ key: l.id, load: l.load, known: true, t, value: 1, spread: l.spread })
  return out
}

/** Bağımsız kontrol: ΣF ve ΣM, çözerken kullanılmayan bir noktaya göre yeniden toplanır. */
export function dogrula(s, r) {
  let hata = 0, olcek = 1e-9
  const o = [1.37, -2.11, s.dim === 3 ? .73 : 0]
  for (const b of Object.keys(s.bodies)) for (const eq of cisimDenklemleri(s, b, o)) {
    let t = 0
    for (const e of etkiler(r, b)) { const q = katsayi(e.t, eq) * e.value; t += q; olcek = Math.max(olcek, Math.abs(q)) }
    hata = Math.max(hata, Math.abs(t))
  }
  return { ok: hata <= olcek * 1e-6, hata }
}

/** Doğru eksenli bir cisim boyunca N, V, M. Kesitin "from" tarafında kalan parçanın dengesi kullanılır. */
export function diyagram(s, r, d) {
  const p = Array.isArray(d.from) ? d.from : r.P[d.from], q = Array.isArray(d.to) ? d.to : r.P[d.to]
  const L = len(sub(q, p)), u = mul(sub(q, p), 1 / L), n = cross(E[2], u)
  const ev = etkiler(r, d.body).map(e => {
    need(e.t.r || !e.t.M, 'Diyagram için momentin etkidiği noktayı ("at") yaz.')
    return { ...e, x: dot(sub(e.t.r, p), u) }
  })
  const eps = L * 1e-7
  const at = x => {
    const c = add(p, mul(u, x))
    let F = [0, 0, 0], M = 0
    const put = (r0, f, m) => { if (f) { F = add(F, f); M += cross(sub(r0, c), f)[2] } if (m) M += m[2] }
    for (const e of ev) {
      if (e.spread) {
        const { p: a, q: b, a: wa, b: wb, u: dir } = e.spread, xa = dot(sub(a, p), u), xb = dot(sub(b, p), u), W = len(sub(b, a))
        if (Math.abs(xb - xa) < eps) { if (e.x < x) put(e.t.r, e.t.F); continue }
        const ta = Math.min(1, Math.max(0, xb > xa ? (x - xa) / (xb - xa) : (xa - x) / (xa - xb)))
        // from tarafında kalan kısım: xb > xa ise [0,ta], değilse [ta,1]
        const [t0, t1] = xb > xa ? [0, ta] : [ta, 1]
        if (t1 - t0 < 1e-12) continue
        const w0 = wa + (wb - wa) * t0, w1 = wa + (wb - wa) * t1, S = (w0 + w1) / 2 * W * (t1 - t0)
        const tc = Math.abs(w0 + w1) < 1e-12 ? .5 : (w0 + 2 * w1) / (3 * (w0 + w1))
        put(add(a, mul(sub(b, a), t0 + (t1 - t0) * tc)), mul(dir, S))
      } else if (e.x < x) put(e.t.r, e.t.F && mul(e.t.F, e.value), e.t.M && mul(e.t.M, e.value))
    }
    const z = v => Math.abs(v) < 1e-9 ? 0 : v
    return { x, N: z(-dot(F, u)), V: z(dot(F, n)), M: z(-M) }
  }
  const xs = new Set()
  for (let i = 0; i <= 120; i++) xs.add(L * i / 120)
  for (const e of ev) for (const x of e.spread ? [dot(sub(e.spread.p, p), u), dot(sub(e.spread.q, p), u)] : [e.x]) if (x > -eps && x < L + eps) { xs.add(Math.max(0, x - eps)); xs.add(Math.min(L, x + eps)) }
  const pts = [...xs].sort((a, b) => a - b).map(at)
  // Kesmenin işaret değiştirdiği yerde moment en büyük olabilir; o noktayı da ekle.
  for (let i = pts.length - 1; i > 0; i--) if (pts[i - 1].V * pts[i].V < 0 && pts[i].x - pts[i - 1].x > 3 * eps) {
    let a = pts[i - 1], b = pts[i]
    for (let k = 0; k < 50; k++) { const m = at((a.x + b.x) / 2); if (a.V * m.V <= 0) b = m; else a = m }
    pts.splice(i, 0, a)
  }
  return { L, pts, at }
}

/** Bir parametre artınca cevap ne olur? Tahmin sorularının doğru cevabını kod bulur. */
export function duyarlilik(s, param, name, vals = varsayilan(s)) {
  const p = s.params[param], lo = p.min ?? 0, hi = p.max ?? vals[param] * 2
  const say = x => Math.abs(coz(s, { ...vals, [param]: x }).cevap.find(q => q.name === name).value)
  const v = vals[param], h = (hi - lo) * .12
  const b = Math.min(hi, v + h), a = b > v ? v : Math.max(lo, v - h)
  const f0 = say(a), f1 = say(b > v ? b : v), t = Math.max(Math.abs(f0), Math.abs(f1), 1e-9)
  return Math.abs(f1 - f0) < t * 1e-4 ? 'değişmez' : f1 > f0 ? 'artar' : 'azalır'
}
