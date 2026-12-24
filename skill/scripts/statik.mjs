// src/arac.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// src/ifade.mjs
var D = Math.PI / 180;
var FN = {
  sin: (x) => Math.sin(x * D),
  cos: (x) => Math.cos(x * D),
  tan: (x) => Math.tan(x * D),
  asin: (x) => Math.asin(x) / D,
  acos: (x) => Math.acos(x) / D,
  atan: (x) => Math.atan(x) / D,
  atan2: (y, x) => Math.atan2(y, x) / D,
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max
};
var TOKEN = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)|(\*\*|[-+*/^(),]))/uy;
var cache = /* @__PURE__ */ new Map();
function compile(text) {
  const t = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    if (!text.slice(TOKEN.lastIndex).trim()) break;
    const at = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) throw Error(`"${text}" ifadesinde ${at + 1}. karakter anlaşılmadı.`);
    t.push(m[1] ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] === "**" ? "^" : m[3] });
  }
  let i = 0;
  const refs = /* @__PURE__ */ new Set();
  const op = (o) => t[i]?.op === o && (i++, true);
  const need2 = (o) => {
    if (!op(o)) throw Error(`"${text}" ifadesinde "${o}" bekleniyordu.`);
  };
  function sum() {
    let a = product();
    for (; ; ) {
      if (op("+")) {
        const l = a, r = product();
        a = (s) => l(s) + r(s);
      } else if (op("-")) {
        const l = a, r = product();
        a = (s) => l(s) - r(s);
      } else return a;
    }
  }
  function product() {
    let a = unary();
    for (; ; ) {
      if (op("*")) {
        const l = a, r = unary();
        a = (s) => l(s) * r(s);
      } else if (op("/")) {
        const l = a, r = unary();
        a = (s) => l(s) / r(s);
      } else return a;
    }
  }
  function unary() {
    if (op("-")) {
      const a2 = unary();
      return (s) => -a2(s);
    }
    if (op("+")) return unary();
    const a = atom();
    if (op("^")) {
      const b = unary();
      return (s) => a(s) ** b(s);
    }
    return a;
  }
  function atom() {
    const k = t[i++];
    if (!k) throw Error(`"${text}" ifadesi yarım kalmış.`);
    if ("n" in k) return () => k.n;
    if (k.op === "(") {
      const a = sum();
      need2(")");
      return a;
    }
    if (k.id) {
      if (t[i]?.op === "(") {
        const f = Object.hasOwn(FN, k.id) && FN[k.id];
        if (!f) throw Error(`"${k.id}" diye bir işlev yok.`);
        i++;
        const args = [sum()];
        while (op(",")) args.push(sum());
        need2(")");
        return (s) => f(...args.map((a) => a(s)));
      }
      if (k.id === "pi") return () => Math.PI;
      refs.add(k.id);
      return (s) => {
        if (!Object.hasOwn(s, k.id)) throw Error(`"${k.id}" tanımlı değil ("${text}").`);
        return s[k.id];
      };
    }
    throw Error(`"${text}" ifadesinde "${k.op}" beklenmiyordu.`);
  }
  const run = sum();
  if (i < t.length) throw Error(`"${text}" ifadesinin sonunda fazlalık var.`);
  return { run, refs: [...refs] };
}
function get(text) {
  if (!cache.has(text)) cache.set(text, compile(text));
  return cache.get(text);
}
function hesapla(x, scope = {}) {
  const v = typeof x === "number" ? x : typeof x === "string" ? get(x).run(scope) : NaN;
  if (!Number.isFinite(v)) throw Error(`"${x}" sayıya çevrilemedi.`);
  return v;
}
var degiskenler = (x) => typeof x === "string" ? get(x).refs : [];

// src/motor.mjs
var G = 9.81;
var AX = ["x", "y", "z"];
var E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
var add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var len = (a) => Math.hypot(...a);
var O = [0, 0, 0];
function fail(m) {
  throw Error(m);
}
function need(c, m) {
  if (!c) fail(m);
}
var unit = (a, m) => {
  const l = len(a);
  need(l > 1e-12, m);
  return mul(a, 1 / l);
};
var cismi = (s, b) => typeof s.bodies[b] === "string" ? { type: s.bodies[b] } : s.bodies[b];
function denetle(s) {
  need(s && typeof s === "object", "Sahne bir JSON nesnesi olmalı.");
  need(s.dim === 2 || s.dim === 3, '"dim" 2 veya 3 olmalı.');
  need(s.up === void 0 || ["x", "y", "z"].includes(s.up), '"up" x, y veya z olmalı.');
  need(s.points && Object.keys(s.points).length, '"points" boş.');
  need(s.bodies && Object.keys(s.bodies).length, '"bodies" boş.');
  need(Array.isArray(s.connections) && s.connections.length, '"connections" boş.');
  need(Object.keys(s.points).length <= 120 && s.connections.length <= 150, "Sahne çok büyük.");
  for (const [k, p] of Object.entries(s.points))
    need(Array.isArray(p) && (p.length === s.dim || p.length === 3), `${k} noktasında ${s.dim} koordinat olmalı.`);
  for (const b of Object.keys(s.bodies))
    need(["rigid", "particle"].includes(cismi(s, b)?.type), `${b} cismi "rigid" veya "particle" olmalı.`);
  const point = (p, w) => need(Array.isArray(p) || Object.hasOwn(s.points, p), `${w}: "${p}" noktası tanımlı değil.`);
  const body = (b, w, ground = true) => need(ground && (b === void 0 || b === "ground") || Object.hasOwn(s.bodies, b), `${w}: "${b}" cismi tanımlı değil.`);
  const ids = /* @__PURE__ */ new Set();
  for (const c of s.connections) {
    const w = `${c.id ?? "?"} bağlantısı`;
    need(typeof c.id === "string" && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(c.id), `Bağlantı kimliği yalnız harf, rakam ve _ içermeli: "${c.id}".`);
    need(!ids.has(c.id), `${c.id} kimliği iki kez kullanılmış.`);
    ids.add(c.id);
    if (c.type === "rope") {
      need(Array.isArray(c.pulls) && c.pulls.length, `${w}: "pulls" boş.`);
      for (const p of c.pulls) {
        body(p.body, w);
        point(p.at, w);
        if ("toward" in p) point(p.toward, w);
        else need(Array.isArray(p.dir), `${w}: her çekişte "toward" veya "dir" olmalı.`);
      }
      continue;
    }
    need(["pin", "fixed", "bearing", "roller", "link", "cable", "force", "moment"].includes(c.type), `${w}: "${c.type}" tipi yok.`);
    body(c.a, w, false);
    body(c.b, w);
    if (c.type === "link" || c.type === "cable") {
      point(c.from, w);
      point(c.to, w);
    } else if (c.type !== "moment") point(c.at, w);
    if (c.type === "roller") need(Array.isArray(c.normal), `${w}: "normal" eksik.`);
    if (c.type === "bearing") need(s.dim === 3 && Array.isArray(c.axis), `${w}: yatak yalnız 3B'de ve "axis" ile kullanılır.`);
    if (c.type === "force") need(Array.isArray(c.dir), `${w}: "dir" eksik.`);
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const w = `${l.name ?? i + 1 + ". yük"}`;
    body(l.body, w, false);
    if ("w0" in l || "w1" in l) {
      need("w0" in l && "w1" in l && Array.isArray(l.dir), `${w}: yayılı yükte w0, w1 ve dir olmalı.`);
      point(l.from, w);
      point(l.to, w);
    } else if ("moment" in l) {
      if (l.at !== void 0) point(l.at, w);
    } else {
      need(Array.isArray(l.force), `${w}: "force", "moment" veya yayılı yük bilgisi olmalı.`);
      point(l.at, w);
    }
  }
  for (const q of s.ask ?? []) need(q.expr !== void 0 || ids.has(q.of), `Sorulan "${q.name}" bir bağlantıya bağlı değil.`);
  for (const [k, g] of Object.entries(s.groups ?? {})) {
    need(Array.isArray(g.bodies) && g.bodies.length, `${k} grubunda "bodies" yok.`);
    g.bodies.forEach((b) => body(b, `${k} grubu`, false));
    need(!Object.hasOwn(s.bodies, k), `${k} hem cisim hem grup adı.`);
  }
  for (const f of s.fbd ?? []) need(f === "*" || Object.hasOwn(s.bodies, f) || Object.hasOwn(s.groups ?? {}, f), `"fbd" içindeki "${f}" tanımlı değil.`);
  for (const d of s.diagrams ?? []) {
    need(s.dim === 2, "N-V-M diyagramı yalnız 2B sahnelerde var.");
    body(d.body, "Diyagram", false);
    point(d.from, "Diyagram");
    point(d.to, "Diyagram");
  }
  return s;
}
function varsayilan(s) {
  const v = {};
  for (const [k, p] of Object.entries(s.params ?? {})) v[k] = typeof p === "object" ? +p.value : +p;
  return v;
}
function kur(s, vals) {
  const sc = { g: G, ...vals };
  const num = (x) => hesapla(x, sc);
  const vec = (a) => [num(a[0] ?? 0), num(a[1] ?? 0), num(a[2] ?? 0)];
  const P = Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, vec(p)]));
  const pos = (p) => Array.isArray(p) ? vec(p) : P[p];
  const unknowns = [], knowns = [];
  const D2 = s.dim, M = D2 === 2 ? [2] : [0, 1, 2];
  const pair = (c, r, F, Mo) => {
    const out = [{ body: c.a, r, F, M: Mo }];
    if (c.b && c.b !== "ground") out.push({ body: c.b, r, F: F && mul(F, -1), M: Mo && mul(Mo, -1) });
    return out;
  };
  for (const c of s.connections) {
    const un = (comp, parts) => unknowns.push({ key: c.id + "." + comp, con: c, comp, parts });
    if (c.type === "pin" || c.type === "fixed" || c.type === "bearing") {
      let dirs = AX.slice(0, D2).map((_, k) => k);
      if (c.type === "bearing") {
        const u = unit(vec(c.axis), `${c.id}: eksen sıfır.`), k = u.findIndex((x) => Math.abs(x) > 0.999);
        need(k >= 0, `${c.id}: yatak ekseni x, y veya z olmalı.`);
        dirs = dirs.filter((d) => d !== k);
      }
      for (const k of dirs) un("f" + AX[k], pair(c, pos(c.at), E[k]));
      if (c.type === "fixed") for (const k of M) un("m" + AX[k], pair(c, pos(c.at), null, E[k]));
    } else if (c.type === "roller") un("N", pair(c, pos(c.at), unit(vec(c.normal), `${c.id}: normal sıfır.`)));
    else if (c.type === "link" || c.type === "cable") {
      const p = pos(c.from), q = pos(c.to), u = unit(sub(q, p), `${c.id}: iki ucu aynı noktada.`);
      const parts = [{ body: c.a, r: p, F: u }];
      if (c.b && c.b !== "ground") parts.push({ body: c.b, r: q, F: mul(u, -1) });
      un("T", parts);
    } else if (c.type === "rope") un("T", c.pulls.filter((p) => p.body && p.body !== "ground").map((p) => {
      const r = pos(p.at);
      return { body: p.body, r, F: unit("toward" in p ? sub(pos(p.toward), r) : vec(p.dir), `${c.id}: ip yönü sıfır.`) };
    }));
    else if (c.type === "force") un("F", [{ body: c.a, r: pos(c.at), F: unit(vec(c.dir), `${c.id}: yön sıfır.`) }]);
    else if (c.type === "moment") un("M", [{ body: c.a, r: c.at ? pos(c.at) : O, M: unit(vec(c.dir ?? E[2]), `${c.id}: yön sıfır.`) }]);
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const id = l.id ?? "yuk" + (i + 1), base = { id, load: l };
    if ("w0" in l) {
      const p = pos(l.from), q = pos(l.to), L = len(sub(q, p)), a = num(l.w0), b = num(l.w1), u = unit(vec(l.dir), `${id}: yön sıfır.`);
      const R = (a + b) / 2 * L, t = Math.abs(a + b) < 1e-12 ? 0.5 : (a + 2 * b) / (3 * (a + b));
      knowns.push({ ...base, spread: { p, q, a, b, u }, parts: [{ body: l.body, r: add(p, mul(sub(q, p), t)), F: mul(u, R) }] });
    } else if ("moment" in l) {
      const m = Array.isArray(l.moment) ? vec(l.moment) : [0, 0, num(l.moment)];
      knowns.push({ ...base, parts: [{ body: l.body, r: l.at !== void 0 ? pos(l.at) : null, M: m }] });
    } else knowns.push({ ...base, parts: [{ body: l.body, r: pos(l.at), F: vec(l.force) }] });
  }
  return { P, unknowns, knowns, sc };
}
var katsayi = (t, eq) => eq.k === "F" ? t.F ? t.F[eq.i] : 0 : (t.F ? cross(sub(t.r, eq.o), t.F)[eq.i] : 0) + (t.M ? t.M[eq.i] : 0);
function cisimDenklemleri(s, b, o) {
  const F = AX.slice(0, s.dim).map((_, i) => ({ k: "F", i }));
  return !Array.isArray(b) && cismi(s, b).type === "particle" ? F : F.concat((s.dim === 2 ? [2] : [0, 1, 2]).map((i) => ({ k: "M", i, o })));
}
function indirge(rows, rhs, m) {
  const A = rows.map((r2, i) => [...r2, rhs[i]]), n = A.length;
  const big = Math.max(1e-300, ...rows.flat().map(Math.abs)), tol = big * 1e-9;
  const free = new Set(Array.from({ length: m }, (_, j) => j)), piv = [];
  let r = 0;
  while (r < n && free.size) {
    let best = tol, bi = -1, bj = -1;
    for (let i = r; i < n; i++) for (const j of free) if (Math.abs(A[i][j]) > best) {
      best = Math.abs(A[i][j]);
      bi = i;
      bj = j;
    }
    if (bi < 0) break;
    [A[r], A[bi]] = [A[bi], A[r]];
    const p = A[r][bj];
    for (let j = 0; j <= m; j++) A[r][j] /= p;
    for (let i = 0; i < n; i++) if (i !== r && A[i][bj]) {
      const f = A[i][bj];
      for (let j = 0; j <= m; j++) A[i][j] -= f * A[r][j];
    }
    piv.push(bj);
    free.delete(bj);
    r++;
  }
  const x = Array(m).fill(0), tek = Array(m).fill(false);
  piv.forEach((j, i) => {
    x[j] = A[i][m];
    tek[j] = [...free].every((k) => Math.abs(A[i][k]) < 1e-7);
  });
  const artik = Math.max(0, ...A.slice(r).map((a) => Math.abs(a[m])));
  return { x, tek, rank: r, artik };
}
function cozSabit(s, vals) {
  const sys = kur(s, vals), { unknowns: U, knowns: K, P } = sys, m = U.length;
  const boy = Math.max(1e-9, ...Object.values(P).map((p) => len(sub(p, Object.values(P)[0]))));
  const rows = [], rhs = [];
  for (const b of Object.keys(s.bodies)) for (const eq of cisimDenklemleri(s, b, O)) {
    const k = eq.k === "M" ? 1 / boy : 1, sum = (ps) => ps.reduce((a, t) => a + (t.body === b ? katsayi(t, eq) : 0), 0);
    rows.push(U.map((u) => sum(u.parts) * k * (u.comp[0].toLowerCase() === "m" ? boy : 1)));
    rhs.push(-K.reduce((a, l) => a + sum(l.parts), 0) * k);
  }
  const { x, tek, rank, artik } = indirge(rows, rhs, m);
  U.forEach((u, i) => {
    u.value = x[i] * (u.comp[0].toLowerCase() === "m" ? boy : 1);
    if (Math.abs(u.value) < 1e-10) u.value = 0;
    u.tek = tek[i];
  });
  const olcek2 = Math.max(1e-9, ...rhs.map(Math.abs));
  return { ...sys, rank, denklem: rows.length, dengede: artik <= olcek2 * 1e-7, artik, vals };
}
function kapsam(s, r) {
  const sc = { ...r.sc };
  for (const [k, p] of Object.entries(r.P)) AX.forEach((a, i) => {
    sc[k + "." + a] = p[i];
  });
  const top = {};
  for (const u of r.unknowns) {
    sc[u.key] = u.value;
    if (u.comp[0] === "f") top[u.con.id] = Math.hypot(top[u.con.id] ?? 0, u.value);
  }
  for (const k in top) sc[k + ".mag"] = top[k];
  return sc;
}
function coz(s, vals = varsayilan(s)) {
  const G0 = s.solve;
  let v = { ...vals }, r;
  if (G0) {
    const ks = Object.keys(G0.params), eqs = G0.conditions.map((c) => {
      const [l, h, x] = c.split("=");
      need(h !== void 0 && x === void 0, `"${c}" koşulu "sol = sağ" biçiminde olmalı.`);
      return [l, h];
    });
    need(ks.length === eqs.length, "Aranan geometri sayısı ile koşul sayısı eşit olmalı.");
    const f = (X2) => {
      const q = cozSabit(s, { ...vals, ...Object.fromEntries(ks.map((k, i) => [k, X2[i]])) }), sc = kapsam(s, q);
      return eqs.map(([l, h]) => {
        const a = hesapla(l, sc), b = hesapla(h, sc);
        return (a - b) / Math.max(1e-6, Math.abs(a), Math.abs(b));
      });
    };
    let X = ks.map((k) => hesapla(G0.params[k].guess ?? G0.params[k], { g: G, ...vals })), F = f(X);
    const nrm = (a) => Math.hypot(...a);
    for (let it = 0; it < 60 && nrm(F) > 1e-11; it++) {
      const J = F.map(() => []);
      X.forEach((x, j) => {
        const h = 1e-6 * Math.max(1, Math.abs(x)), Y = X.slice();
        Y[j] += h;
        f(Y).forEach((y, i) => {
          J[i][j] = (y - F[i]) / h;
        });
      });
      const d = indirge(J, F.map((y) => -y), ks.length).x;
      let t = 1, done = false;
      while (t > 1e-5) {
        try {
          const Y = X.map((x, j) => x + t * d[j]), H = f(Y);
          if (nrm(H) < nrm(F)) {
            X = Y;
            F = H;
            done = true;
            break;
          }
        } catch {
        }
        t /= 2;
      }
      if (!done) break;
    }
    need(nrm(F) < 1e-7, "Bu değerlerle istenen koşulu sağlayan bir konum bulunamadı.");
    ks.forEach((k, i) => {
      v[k] = X[i];
    });
  }
  r = cozSabit(s, v);
  r.vals = v;
  r.belirsiz = r.unknowns.filter((u) => !u.tek).map((u) => u.key);
  need(r.dengede, "Bu düzenek verilen yüklerle dengede kalamıyor. Eksik bir mesnet veya yanlış bir yön olabilir.");
  r.scope = kapsam(s, r);
  for (const l of G0 ? Object.entries(G0.params) : []) {
    const [k, p] = l;
    if (typeof p === "object") need((p.min === void 0 || v[k] >= p.min - 1e-9) && (p.max === void 0 || v[k] <= p.max + 1e-9), p.message ?? `${p.label ?? k} fiziksel sınırların dışında kaldı.`);
  }
  for (const c of s.limits ?? []) need(hesapla(c.expr, r.scope) >= -1e-9, c.message ?? "Bu değerler geometriye uymuyor.");
  r.cevap = (s.ask ?? []).map((q) => ({ ...q, value: q.expr !== void 0 ? hesapla(q.expr, r.scope) : r.scope[q.of + "." + (q.comp ?? "T")], refs: q.expr !== void 0 ? degiskenler(q.expr) : [q.of + "." + (q.comp ?? "T")] }));
  for (const q of r.cevap) need(Number.isFinite(q.value), `Sorulan "${q.name}" hesaplanamadı. "comp" alanını kontrol et.`);
  r.uyari = [];
  for (const u of r.unknowns) {
    if ((u.con.type === "cable" || u.con.type === "rope") && u.value < -1e-6) r.uyari.push(`${u.con.name ?? u.con.id}: kablo itemez, bu değerlerle gevşer.`);
    if (u.con.type === "roller" && !u.con.bothSides && u.value < -1e-6) r.uyari.push(`${u.con.name ?? u.con.id}: yüzey cismi çekemez, temas kopar.`);
  }
  return r;
}
function etkiler(r, b) {
  const set = Array.isArray(b) ? b : [b], out = [];
  for (const u of r.unknowns) {
    const ps = u.parts.filter((t) => set.includes(t.body));
    if (ps.length > 1) {
      const F = ps.reduce((a, t) => t.F ? add(a, t.F) : a, O), M = ps.reduce((a, t) => add(a, add(t.F ? cross(t.r, t.F) : O, t.M ?? O)), O);
      if (len(F) < 1e-9 && len(M) < 1e-9) continue;
    }
    ps.forEach((t, i) => out.push({ key: u.key, u, con: u.con, comp: u.comp, t, n: i, value: u.value }));
  }
  for (const l of r.knowns) for (const t of l.parts) if (set.includes(t.body)) out.push({ key: l.id, load: l.load, known: true, t, value: 1, spread: l.spread });
  return out;
}
function dogrula(s, r) {
  let hata = 0, olcek2 = 1e-9;
  const o = [1.37, -2.11, s.dim === 3 ? 0.73 : 0];
  for (const b of Object.keys(s.bodies)) for (const eq of cisimDenklemleri(s, b, o)) {
    let t = 0;
    for (const e of etkiler(r, b)) {
      const q = katsayi(e.t, eq) * e.value;
      t += q;
      olcek2 = Math.max(olcek2, Math.abs(q));
    }
    hata = Math.max(hata, Math.abs(t));
  }
  return { ok: hata <= olcek2 * 1e-6, hata };
}
function diyagram(s, r, d) {
  const p = Array.isArray(d.from) ? d.from : r.P[d.from], q = Array.isArray(d.to) ? d.to : r.P[d.to];
  const L = len(sub(q, p)), u = mul(sub(q, p), 1 / L), n = cross(E[2], u);
  const ev = etkiler(r, d.body).map((e) => {
    need(e.t.r || !e.t.M, 'Diyagram için momentin etkidiği noktayı ("at") yaz.');
    return { ...e, x: dot(sub(e.t.r, p), u) };
  });
  const eps = L * 1e-7;
  const at = (x) => {
    const c = add(p, mul(u, x));
    let F = [0, 0, 0], M = 0;
    const put = (r0, f, m) => {
      if (f) {
        F = add(F, f);
        M += cross(sub(r0, c), f)[2];
      }
      if (m) M += m[2];
    };
    for (const e of ev) {
      if (e.spread) {
        const { p: a, q: b, a: wa, b: wb, u: dir } = e.spread, xa = dot(sub(a, p), u), xb = dot(sub(b, p), u), W = len(sub(b, a));
        if (Math.abs(xb - xa) < eps) {
          if (e.x < x) put(e.t.r, e.t.F);
          continue;
        }
        const ta = Math.min(1, Math.max(0, xb > xa ? (x - xa) / (xb - xa) : (xa - x) / (xa - xb)));
        const [t0, t1] = xb > xa ? [0, ta] : [ta, 1];
        if (t1 - t0 < 1e-12) continue;
        const w0 = wa + (wb - wa) * t0, w1 = wa + (wb - wa) * t1, S = (w0 + w1) / 2 * W * (t1 - t0);
        const tc = Math.abs(w0 + w1) < 1e-12 ? 0.5 : (w0 + 2 * w1) / (3 * (w0 + w1));
        put(add(a, mul(sub(b, a), t0 + (t1 - t0) * tc)), mul(dir, S));
      } else if (e.x < x) put(e.t.r, e.t.F && mul(e.t.F, e.value), e.t.M && mul(e.t.M, e.value));
    }
    const z = (v) => Math.abs(v) < 1e-9 ? 0 : v;
    return { x, N: z(-dot(F, u)), V: z(dot(F, n)), M: z(-M) };
  };
  const xs = /* @__PURE__ */ new Set();
  for (let i = 0; i <= 120; i++) xs.add(L * i / 120);
  for (const e of ev) for (const x of e.spread ? [dot(sub(e.spread.p, p), u), dot(sub(e.spread.q, p), u)] : [e.x]) if (x > -eps && x < L + eps) {
    xs.add(Math.max(0, x - eps));
    xs.add(Math.min(L, x + eps));
  }
  const pts = [...xs].sort((a, b) => a - b).map(at);
  for (let i = pts.length - 1; i > 0; i--) if (pts[i - 1].V * pts[i].V < 0 && pts[i].x - pts[i - 1].x > 3 * eps) {
    let a = pts[i - 1], b = pts[i];
    for (let k = 0; k < 50; k++) {
      const m = at((a.x + b.x) / 2);
      if (a.V * m.V <= 0) b = m;
      else a = m;
    }
    pts.splice(i, 0, a);
  }
  return { L, pts, at };
}

// src/anlat.mjs
var AX2 = ["x", "y", "z"];
var sayi = (x, n = 2) => {
  const a = Math.abs(x);
  if (a < 1e-9) return "0";
  const d = a >= 100 ? Math.min(n, 1) : a < 0.1 ? 4 : a < 10 ? Math.max(n, 3) : n;
  const t = x.toLocaleString("tr-TR", { maximumFractionDigits: d });
  return t === "-0" ? "0" : t.replace("-", "−");
};
function etiket(u) {
  const c = u.con, L = c.label ?? c.id;
  if (c.type === "pin" || c.type === "fixed" || c.type === "bearing") return u.comp[0] === "m" ? `M_${L}${u.comp[1] === "z" ? "" : u.comp[1]}` : `${L}_${u.comp[1]}`;
  if (c.label) return c.label;
  if (/^[TFN](_|$)/.test(c.id)) return c.id;
  return { cable: "T_", link: "F_", roller: "N_", rope: "T_", force: "", moment: "" }[c.type] + c.id;
}
var yukEtiketi = (l, i = 0) => l.label ?? l.id ?? (l.moment !== void 0 ? "M" : "P") + (i || "");
var uyeler = (s, k) => k === "*" ? Object.keys(s.bodies) : s.groups?.[k]?.bodies ?? [k];
var parca = (s, k) => k === "*" || s.groups?.[k] ? uyeler(s, k) : k;
var cisimAdi = (s, k) => k === "*" ? "Tüm düzenek" : s.groups?.[k]?.label ?? cismi(s, k).label ?? (cismi(s, k).type === "particle" ? k + " düğümü" : k);
function incelenecek(s) {
  if (s.fbd?.length) return s.fbd;
  const R = Object.keys(s.bodies).filter((b) => cismi(s, b).type === "rigid");
  return R.length ? R : Object.keys(s.bodies);
}
var denklemAdi = (s, eq, nokta) => eq.k === "F" ? `ΣF_${AX2[eq.i]}` : `ΣM_${nokta ?? "O"}${s.dim === 3 ? "," + AX2[eq.i] : ""}`;
function terimler(s, r, k, eq) {
  const m = /* @__PURE__ */ new Map();
  let i = 0;
  for (const e of etkiler(r, parca(s, k))) {
    if (!m.has(e.key)) m.set(e.key, { key: e.key, known: !!e.known, ad: e.known ? yukEtiketi(e.load, ++i) : etiket(e.u), kat: 0, buyuk: 0, es: [] });
    const t = m.get(e.key);
    t.kat += katsayi(e.t, eq);
    t.es.push(e);
    t.buyuk = Math.max(t.buyuk, len(e.t.F ?? e.t.M));
  }
  const top = Math.max(1e-9, ...[...m.values()].filter((t) => !t.known).map((t) => Math.abs(t.kat)));
  const topK = Math.max(1e-9, ...[...m.values()].filter((t) => t.known).map((t) => t.buyuk));
  for (const t of m.values()) {
    if (Math.abs(t.kat) < (t.known ? topK : Math.max(1, top)) * 1e-7) t.kat = 0;
    t.isaret = Math.sign(t.kat);
  }
  return [...m.values()];
}
function bilinenler(r, denklemler) {
  const keys = r.unknowns.map((u) => u.key), out = {};
  if (!denklemler.length) return out;
  const L = Math.max(1e-9, ...denklemler.flatMap((d) => d.filter((t) => !t.known).map((t) => Math.abs(t.kat))));
  const rows = denklemler.map((d) => keys.map((k) => (d.find((t) => t.key === k && !t.known)?.kat ?? 0) / L));
  const rhs = denklemler.map((d) => -d.filter((t) => t.known).reduce((a, t) => a + t.kat, 0) / L);
  const q = indirge(rows, rhs, keys.length);
  keys.forEach((k, i) => {
    if (q.tek[i]) out[k] = q.x[i];
  });
  return out;
}
function hedefler(s, r) {
  const keys = new Set(r.unknowns.map((u) => u.key));
  const g = s.goal ?? r.cevap.flatMap((q) => q.refs).flatMap((k) => k.endsWith(".mag") ? [...keys].filter((x) => x.startsWith(k.slice(0, -3) + "f")) : [k]);
  return [...new Set(g)].filter((k) => keys.has(k));
}
function momentNoktalari(s, r, k) {
  const E2 = etkiler(r, parca(s, k)), out = [];
  for (const [n, p] of Object.entries(r.P)) if (/^\p{Lu}\d?$/u.test(n) && E2.some((e) => e.t.r && len(sub(e.t.r, p)) < 1e-9)) out.push([n, p]);
  return out;
}
function gecerli(t, r) {
  let a = 0, m = 1e-9;
  for (const x of t) {
    const q = x.kat * (x.known ? 1 : r.scope[x.key]);
    a += q;
    m = Math.max(m, Math.abs(q), x.buyuk * 1e-3);
  }
  return Math.abs(a) < m * 1e-6;
}
var tekParcacik = (s, k) => {
  const p = parca(s, k);
  return !Array.isArray(p) && cismi(s, p).type === "particle";
};
function adaylar(s, r) {
  const out = [], ks = [.../* @__PURE__ */ new Set([...incelenecek(s), "*", ...Object.keys(s.groups ?? {}), ...Object.keys(s.bodies)])];
  for (const k of ks) {
    for (const eq of cisimDenklemleri(s, parca(s, k), [0, 0, 0])) if (eq.k === "F") out.push({ k, eq });
    if (!tekParcacik(s, k)) {
      for (const [n, p] of momentNoktalari(s, r, k)) for (const eq of cisimDenklemleri(s, parca(s, k), p)) if (eq.k === "M") out.push({ k, eq, nokta: n });
    }
  }
  for (const a of out) a.t = terimler(s, r, a.k, a.eq);
  return out.filter((a) => a.t.some((t) => !t.known && t.kat) && gecerli(a.t, r));
}
function yol(s, r, bas = []) {
  const A = adaylar(s, r), hedef = hedefler(s, r), sec = [];
  let D2 = bas.slice(), bil = bilinenler(r, D2);
  const yeni = (a) => a.t.filter((t) => !t.known && t.kat && !(t.key in bil));
  const bitti = () => hedef.every((k) => k in bil);
  for (let i = 0; i < 40 && !bitti(); i++) {
    let c = A.map((a) => ({ a, y: yeni(a) })).filter((x) => x.y.length);
    if (!c.length) break;
    const tek = c.filter((x) => x.y.length === 1);
    let add_ = null;
    if (tek.length) {
      const h = tek.find((x) => hedef.includes(x.y[0].key));
      add_ = [(h ?? tek.sort((p, q) => p.a.t.filter((t) => t.kat).length - q.a.t.filter((t) => t.kat).length)[0]).a];
    } else {
      c.sort((p, q) => p.y.length - q.y.length);
      c = c.slice(0, 40);
      out: for (let i1 = 0; i1 < c.length; i1++) for (let i2 = i1 + 1; i2 < c.length; i2++) {
        const b2 = bilinenler(r, [...D2, c[i1].a.t, c[i2].a.t]);
        if (Object.keys(b2).length > Object.keys(bil).length) {
          add_ = [c[i1].a, c[i2].a];
          break out;
        }
      }
      if (!add_) add_ = [c[0].a];
    }
    for (const a of add_) {
      D2.push(a.t);
      const once = bil;
      bil = bilinenler(r, D2);
      sec.push({ ...a, bulunan: Object.keys(bil).filter((k) => !(k in once)) });
    }
  }
  for (let i = sec.length - 1; i >= 0; i--) {
    const b2 = bilinenler(r, [...bas, ...sec.filter((_, j) => j !== i).map((a) => a.t)]);
    if (hedef.every((k) => k in b2)) sec.splice(i, 1);
  }
  let b = bilinenler(r, bas);
  sec.forEach((a, i) => {
    const n = bilinenler(r, [...bas, ...sec.slice(0, i + 1).map((x) => x.t)]);
    a.bulunan = Object.keys(n).filter((k) => !(k in b));
    b = n;
  });
  return { adim: sec, tamam: hedef.every((k) => k in b), hedef };
}
function yazi(t, bil = {}) {
  const p = [];
  let K = 0;
  for (const x of t) {
    if (!x.kat) continue;
    if (x.known) {
      K += x.kat;
      continue;
    }
    const a = Math.abs(x.kat), one = Math.abs(a - 1) < 1e-9;
    p.push(`${x.kat < 0 ? "− " : p.length ? "+ " : ""}${one ? "" : sayi(a, 3) + "·"}${x.ad}${x.key in bil ? ` (${sayi(bil[x.key])})` : ""}`);
  }
  if (Math.abs(K) > 1e-9) p.push(`${K < 0 ? "− " : p.length ? "+ " : ""}${sayi(Math.abs(K))}`);
  return p.join(" ") + " = 0";
}

// src/parcalar.mjs
var parcalar_default = {
  kasa: [{ tube: [[0, 0], [0, -0.15]], r: 0.012, c: "steel" }, { box: [0, -0.4], size: [0.6, 0.5, 0.5], c: "wood" }, { box: [0, -0.4, 0.26], size: [0.62, 0.07, 0.02], c: "orange" }],
  motor: [{ tube: [[0, 0], [0, -0.2]], r: 0.012, c: "steel" }, { box: [0, -0.42], size: [0.5, 0.32, 0.34], c: "navy" }, { box: [0, -0.23], size: [0.3, 0.08, 0.24], c: "steel" }, { cyl: [[0.25, -0.42], [0.36, -0.42]], r: 0.1, c: "light" }],
  kova: [{ tube: [[-0.16, -0.3], [0, 0], [0.16, -0.3]], r: 0.01, c: "steel" }, { cyl: [[0, -0.3], [0, -0.62]], r: 0.17, c: "blue" }],
  lamba: [{ tube: [[0, 0], [0, -0.2]], r: 0.01, c: "steel" }, { cone: [[0, -0.38], [0, -0.18]], r: 0.17, c: "orange" }, { ball: [0, -0.39], r: 0.055, c: "#ffe9a8" }],
  insan: [{ tube: [[0, 0.06], [0, 0.75]], r: 0.08, c: "navy" }, { tube: [[0, 0.75], [0, 1.25]], r: 0.11, c: "orange" }, { ball: [0, 1.5], r: 0.13, c: "#e8b98f" }]
};

// src/hafiza.mjs
var SURE = { yeni: 3, sicak: 10 };
var KALICI = 2;
var ARSIV = 200;
var bosListe = () => ({ sayac: 0, son: null, aktif: [], arsiv: [] });
var nesne = (x) => x && typeof x === "object" && !Array.isArray(x);
function kat(x, y, yol2) {
  if (yol2 === "params") {
    const o = { ...x };
    for (const [k, v] of Object.entries(y)) {
      if (v === null) {
        delete o[k];
        continue;
      }
      const p = nesne(o[k]) ? { ...o[k], ...nesne(v) ? v : { value: v } } : v;
      if (nesne(p) && p.min !== void 0) {
        p.min = Math.min(p.min, p.value);
        p.max = Math.max(p.max, p.value);
      }
      o[k] = p;
    }
    return o;
  }
  if (nesne(x) && nesne(y)) {
    const o = { ...x };
    for (const [k, v] of Object.entries(y)) if (v === null) delete o[k];
    else o[k] = kat(x[k], v, yol2 ? yol2 + "." + k : k);
    return o;
  }
  const an = { connections: "id", loads: "id", ask: "name" }[yol2];
  if (an && Array.isArray(x) && Array.isArray(y)) {
    const o = x.map((e) => structuredClone(e));
    for (const e of y) {
      const i = o.findIndex((q) => q[an] === e[an]);
      if (e.sil) {
        if (i >= 0) o.splice(i, 1);
      } else if (i >= 0) o[i] = "type" in e && e.type !== o[i].type || "force" in e && !("force" in o[i]) || "w0" in e && !("w0" in o[i]) ? e : { ...o[i], ...e };
      else o.push(e);
    }
    return o;
  }
  return structuredClone(y);
}
function birlestir(a, b) {
  const { question, given, assumptions, image, base, ...kok } = a, { base: _, ...fark } = b;
  return kat(kok, fark, "");
}
function topla(bolumler) {
  let s = {};
  for (const { sira, son, ...b } of [...bolumler].sort((a, b2) => a.sira - b2.sira)) s = kat(s, b, "");
  return s;
}
function parcalariAc(s) {
  if (!JSON.stringify(s).includes('"part"')) return s;
  const ac = (liste) => liste.flatMap((q2) => {
    if (!q2?.part) return [q2];
    const P = Object.hasOwn(s.parts ?? {}, q2.part) && s.parts[q2.part] || Object.hasOwn(parcalar_default, q2.part) && parcalar_default[q2.part];
    if (!Array.isArray(P)) throw Error(`"${q2.part}" diye bir parça yok.`);
    const at = typeof q2.at === "string" ? ["x", "y", "z"].map((e) => `${q2.at}.${e}`) : [0, 1, 2].map((i) => q2.at?.[i] ?? 0), k = q2.scale ?? 1;
    const up = s.dim === 3 ? s.up ?? "z" : "y", ek = (v) => ({ x: [v[1], v[2] ?? 0, v[0]], y: [v[0], v[1], v[2] ?? 0], z: [v[0], v[2] ?? 0, v[1]] })[up];
    const nokta = (v) => {
      if (!Array.isArray(v)) throw Error(`"${q2.part}" parçasında yalnız sayısal koordinat kullan.`);
      return ek([q2.flip ? `-(${v[0]})` : v[0], v[1], v[2]]).map((x, i) => `(${at[i]})+(${x})*(${k})`);
    };
    return P.map((e) => {
      const o = { ...e };
      for (const a of ["bar", "cyl", "tube", "cone", "plate"]) if (e[a]) o[a] = e[a].map(nokta);
      for (const a of ["ball", "disk", "box"]) if (e[a]) o[a] = nokta(e[a]);
      for (const a of ["r", "w"]) if (e[a] !== void 0) o[a] = `(${e[a]})*(${k})`;
      if (e.size) o.size = ek(e.size).map((x) => `(${x})*(${k})`);
      if (e.axis) o.axis = ek(e.axis);
      return o;
    });
  });
  const q = { ...s, bodies: Object.fromEntries(Object.entries(s.bodies ?? {}).map(([k, b]) => [k, nesne(b) && b.shape ? { ...b, shape: ac(b.shape) } : b])) };
  if (s.scenery) q.scenery = ac(s.scenery);
  return q;
}
function kullanilanParcalar(s) {
  const o = /* @__PURE__ */ new Set(), gez = (x) => {
    if (Array.isArray(x)) x.forEach(gez);
    else if (nesne(x)) {
      if (typeof x.part === "string") o.add(x.part);
      Object.values(x).forEach(gez);
    }
  };
  gez(s.bodies);
  gez(s.scenery);
  return [...o];
}
function ozet(s) {
  const T = { pin: "mafsal", roller: "makara/temas", fixed: "ankastre", bearing: "yatak", link: "çubuk", cable: "kablo", rope: "ip", force: "aranan kuvvet", moment: "aranan moment" }, n = {};
  for (const c of s.connections) {
    const t = c.spring ? "yay" : T[c.type];
    n[t] = (n[t] ?? 0) + 1;
  }
  const b = Object.keys(s.bodies), ad = b.map((k) => cismi(s, k).label ?? k);
  const yayili = (s.loads ?? []).filter((l) => "w0" in l).length, tek = (s.loads ?? []).length - yayili;
  return `${s.dim}B, ${b.length > 4 ? b.length + " cisim" : ad.join(" + ")}; ${Object.entries(n).map(([t, k]) => k > 1 ? `${k} ${t}` : t).join(", ")}; ${[tek && `${tek} yük`, yayili && `${yayili} yayılı yük`].filter(Boolean).join(", ")}`.slice(0, 160);
}
function ilerlet(liste, olay) {
  const L = { ...bosListe(), ...structuredClone(liste ?? {}) };
  if (L.son === olay.id) {
    for (const y of olay.yeni) {
      const e = L.aktif.find((q) => q.id === y.id);
      if (e) Object.assign(e, { ad: y.ad, ozet: y.ozet });
      else if (!L.arsiv.some((q) => q.id === y.id)) L.aktif.push({ ...y, asama: "yeni", bitis: L.sayac + SURE.yeni });
    }
    return L;
  }
  L.sayac++;
  L.son = olay.id;
  const n = L.sayac, dus = L.aktif.filter((e) => e.asama !== "kalici" && n > e.bitis);
  L.aktif = L.aktif.filter((e) => !dus.includes(e));
  L.arsiv.push(...dus.map(({ id, ad, tur, ozet: ozet2 }) => ({ id, ad, tur, ozet: ozet2 })));
  for (const id of /* @__PURE__ */ new Set([...olay.kullanilan, ...olay.yeni.filter((y) => [...L.aktif, ...L.arsiv].some((e) => e.id === y.id)).map((y) => y.id)])) {
    let e = L.aktif.find((q) => q.id === id);
    if (!e) {
      const i = L.arsiv.findIndex((q) => q.id === id);
      if (i < 0) continue;
      e = { ...L.arsiv.splice(i, 1)[0], asama: "yeni" };
      L.aktif.push(e);
    }
    if (e.asama === "yeni") Object.assign(e, { asama: "sicak", bitis: n + SURE.sicak, tekrar: 0 });
    else if (e.asama === "sicak" && ++e.tekrar >= KALICI) {
      e.asama = "kalici";
      delete e.bitis;
      delete e.tekrar;
    }
  }
  for (const y of olay.yeni) if (![...L.aktif, ...L.arsiv].some((e) => e.id === y.id)) L.aktif.push({ ...y, asama: "yeni", bitis: n + SURE.yeni });
  const sira = { kalici: 0, sicak: 1, yeni: 2 };
  L.aktif.sort((a, b) => sira[a.asama] - sira[b.asama]);
  L.arsiv = L.arsiv.slice(-ARSIV);
  return L;
}

// src/arac.mjs
var [, , komut, ...arg] = process.argv;
var oku = (f) => JSON.parse(readFileSync(f, "utf8"));
var YARDIM = `Kullanım:
  node statik.mjs hazirla sahne-listesi|sahne.json klasor [--liste liste.json] [--model model.json]... [--foto adres]
                                                Farkları işle, denetle, gönderilecek belgeleri ve yeni hafıza listesini yaz
  node statik.mjs kontrol sahne.json            Denetle, çöz, çözüm yolunu yaz
  node statik.mjs karsilastir a.json b.json     Bağımsız iki modelin cevaplarını karşılaştır
  node statik.mjs gom sahne.json sablon.html cikti.html       Sahneyi tek dosyalık sayfaya göm`;
function incele(f, ham = oku(f)) {
  if (ham.base) throw Error("Bu bir fark dosyası. Önce hazirla komutunu çalıştır, sonra onun yazdığı tam-sahne.json dosyasını ver.");
  const s = parcalariAc(denetle(ham)), r = coz(s), sorun = [], not = [];
  if (r.belirsiz.length) sorun.push(`Tek çözüm yok: ${r.belirsiz.join(", ")} belirlenemiyor. Fazla mesnet ya da eksik mafsal olabilir.`);
  if (!dogrula(s, r).ok) sorun.push("Bağımsız denge kontrolü tutmadı.");
  sorun.push(...r.uyari);
  if (!s.ask?.length) sorun.push('"ask" boş: sorunun istediği büyüklükleri ekle.');
  if (!s.given?.length) not.push('"given" yok: öğrenci okuduğun verileri şekille karşılaştıramaz.');
  const kul = /* @__PURE__ */ new Set();
  const gez = (x) => {
    if (typeof x === "string") kul.add(x);
    else if (x && typeof x === "object") Object.values(x).forEach(gez);
  };
  for (const k of ["bodies", "connections", "loads", "dims", "angles", "scenery", "diagrams", "labels"]) gez(s[k]);
  const bos = Object.keys(s.points).filter((p) => !kul.has(p));
  if (bos.length) not.push(`Kullanılmayan nokta: ${bos.join(", ")}`);
  const v0 = varsayilan(s);
  for (const [k, p] of Object.entries(s.params ?? {})) if (typeof p === "object" && p.min !== void 0) {
    if (!(p.min <= p.value && p.value <= p.max)) sorun.push(`${k}: değer min-max aralığının dışında.`);
    for (const v of [p.min, p.max]) try {
      const q = coz(s, { ...v0, [k]: v });
      if (q.uyari.length) not.push(`${k}=${v} iken: ${q.uyari[0]} (aralığı daraltabilirsin)`);
    } catch (e) {
      not.push(`${k}=${v} iken: ${e.message} (aralığı daraltabilirsin)`);
    }
  }
  for (const d of s.diagrams ?? []) diyagram(s, r, d);
  return { s, r, sorun, not };
}
var KUV = { N: 1, kN: 1e3, MN: 1e6 };
var BOY = { m: 1, cm: 0.01, mm: 1e-3 };
function olcek(s, c) {
  if (c.expr !== void 0 && !/^\s*\w+\.\w+\s*$/u.test(c.expr)) return 1;
  const k = c.comp ?? c.expr?.split(".")[1]?.trim() ?? "T", m = k === "M" || /^m[xyz]$/.test(k);
  return (KUV[s.units?.force ?? "N"] ?? 1) * (m ? BOY[s.units?.length ?? "m"] ?? 1 : 1);
}
function bul(f, uygun) {
  const m = readFileSync(f, "utf8"), aday = [];
  const dene = (x) => {
    try {
      aday.push(JSON.parse(x));
    } catch {
    }
  };
  dene(m);
  if (!aday.length) {
    for (const l of m.split("\n")) if (l.trim().startsWith("{")) dene(l);
  }
  if (!aday.length) dene(m.slice(m.indexOf("{"), m.lastIndexOf("}") + 1));
  const gez = (x) => {
    if (!x || typeof x !== "object") return null;
    if (uygun(x)) return x;
    if (typeof x.json === "string") {
      const y = gez(JSON.parse(x.json));
      if (y) return y;
    }
    for (const v of Object.values(x)) {
      const y = gez(v);
      if (y) return y;
    }
    return null;
  };
  for (const a of aday) {
    const y = gez(a);
    if (y) return y;
  }
  return null;
}
function taslakOku(f) {
  const satir = [], gez = (x) => {
    if (!x || typeof x !== "object") return;
    if (x.data && typeof x.data === "object" && /^\d/.test(x.id ?? "")) satir.push(x);
    else Object.values(x).forEach(gez);
  };
  const m = readFileSync(f, "utf8");
  let tek;
  try {
    tek = JSON.parse(m);
    gez(tek);
  } catch {
    for (const l of m.split("\n")) if (l.trim().startsWith("{")) try {
      gez(JSON.parse(l));
    } catch {
    }
  }
  if (satir.length) return { fark: topla(satir.map((x) => ({ ...x.data, sira: parseFloat(x.id) }))), canli: true };
  if (!tek) throw Error("Dosyada sahne ya da canlı bölüm bulunamadı.");
  return { fark: tek, canli: false };
}
function gonder(taslakYolu, klasor, sec) {
  const { fark, canli } = taslakOku(taslakYolu), havuz = /* @__PURE__ */ new Map(), kendi = dirname(fileURLToPath(import.meta.url));
  mkdirSync(klasor, { recursive: true });
  const al = (f) => {
    const m = bul(f, (x) => x.bodies && x.connections || x.parca && x.ad);
    if (m) havuz.set(m.parca ? "parca-" + m.ad : m.id, m);
  };
  for (const d of [join(kendi, "../ornekler"), join(kendi, "../../ornekler")]) if (existsSync(d)) {
    for (const f of readdirSync(d)) if (f.endsWith(".json")) al(join(d, f));
  }
  for (const f of readdirSync(klasor)) if (/^model-.*\.json$/.test(f)) al(join(klasor, f));
  sec.model.forEach(al);
  if (canli && fark.base) throw Error('"base" canlı bölümlerde kullanılmaz. Farkı sahne.json dosyasına yazıp komuta onu ver.');
  let s = fark, aynen = [];
  if (fark.base) {
    const b = havuz.get(fark.base);
    if (!b) throw Error(`"${fark.base}" modeli bulunamadı. Veritabanındaki model/${fark.base} belgesini dosyaya alıp --model ile ver.`);
    if (!fark.id || fark.id === fark.base) throw Error('Yeni sahneye kendi "id" adını ver.');
    if (!fark.title) throw Error('Yeni sahneye "title" yaz.');
    s = birlestir(b, fark);
    const deger = (p) => typeof p === "object" ? p.value : p, fp = fark.params ?? {};
    aynen = [
      ...Object.entries(s.params ?? {}).filter(([k]) => !(k in fp)).map(([k, p]) => `${p.label ?? k} = ${deger(p)} ${p.unit ?? ""}`.trim()),
      ...Object.entries(s.points).filter(([k, p]) => !(k in (fark.points ?? {})) && p.some((x) => typeof x === "number" ? x !== 0 : /\d/.test(x))).map(([k, p]) => `${k} (${p.join("; ")})`),
      ...(s.loads ?? []).filter((l) => !(fark.loads ?? []).some((q) => q.id === l.id)).map((l) => `${l.name ?? l.id}: ${JSON.stringify(l.force ?? l.moment ?? [l.w0, l.w1])}`),
      ...s.connections.filter((c) => !(fark.connections ?? []).some((q) => q.id === c.id)).map((c) => `${c.name ?? c.id} [${c.type}]`)
    ];
  }
  const pk = kullanilanParcalar(s);
  for (const p of pk) if (!s.parts?.[p] && !parcalar_default[p]) {
    const m = havuz.get("parca-" + p);
    if (!m) throw Error(`"${p}" parçası bulunamadı. Tanımını "parts" içine yaz ya da model/parca-${p} belgesini --model ile ver.`);
    s = { ...s, parts: { ...s.parts, [p]: m.parca } };
  }
  if (!/^[a-z0-9-]{1,60}$/.test(s.id ?? "")) throw Error('"id" kısa, küçük harfli ve ASCII olmalı: "vinc-kolu".');
  const { r, sorun, not } = incele(null, s);
  if (sorun.length) return console.log("SORUN VAR\n  " + [...sorun, ...not].join("\n  ")), process.exitCode = 1;
  if (sec.foto) s = { ...s, image: sec.foto };
  const yaz = (ad, x) => {
    const f = join(klasor, ad);
    writeFileSync(f, JSON.stringify(x));
    return f;
  }, is = [];
  yaz("tam-sahne.json", s);
  const soru = canli ? sec.foto ? [["sahne/90", yaz("foto.json", { image: sec.foto })]] : [] : [["sahne/1", yaz("bolum.json", { ...s, fbd: s.fbd ?? incelenecek(s), son: true })]];
  const yeni = [], { image, ...temiz } = s;
  if (!fark.base) {
    yeni.push({ id: s.id, ad: s.title ?? s.id, tur: "model", ozet: ozet(s) });
    is.push(["model/" + s.id, yaz(`model-${s.id}.json`, { json: JSON.stringify(temiz) })]);
  }
  for (const [p, d] of Object.entries(fark.parts ?? {})) if (pk.includes(p)) {
    yeni.push({ id: "parca-" + p, ad: p, tur: "parça", ozet: `${d.length} çizim öğesi` });
    is.push(["model/parca-" + p, yaz(`model-parca-${p}.json`, { json: JSON.stringify({ ad: p, parca: d }) })]);
  }
  const L = ilerlet(sec.liste ? bul(sec.liste, (x) => Array.isArray(x.aktif)) : bosListe(), { id: s.id, kullanilan: [fark.base, ...pk.filter((p) => !fark.parts?.[p]).map((p) => "parca-" + p)].filter(Boolean), yeni });
  is.push(["durum/kutuphane", yaz("liste.json", L)]);
  console.log(`TAMAM: ${s.title}`);
  for (const q of r.cevap) console.log(`  ${q.name} = ${sayi(q.value, 4)} ${q.unit ?? ""}`);
  if (aynen.length) console.log(`
ESKİ MODELDEN AYNEN GELENLER, yeni şekille karşılaştır:
  ${aynen.join("\n  ")}`);
  if (fark.base && JSON.stringify(havuz.get(fark.base).units ?? {}) !== JSON.stringify(s.units ?? {})) console.log("\nDİKKAT: birimler eski modelden farklı. Devralınan her yükü ve ölçüyü yeni birime çevir.");
  if (not.length) console.log("\nNOTLAR\n  " + not.join("\n  "));
  const yazdir = (q) => q.forEach(([p, f]) => console.log(`  ${p}  ←  ${f}`));
  if (soru.length) {
    console.log("\nSORUNUN SAYFASINA YAZ");
    yazdir(soru);
  }
  console.log("\nHAFIZA SAYFASINA TEK ÇAĞRIDA YAZ (varsa belgenin sürümünü de ver)");
  yazdir(is);
}
try {
  if (komut === "kontrol" && arg[0]) {
    const { s, r, sorun, not } = incele(arg[0]), b = s.units?.force ?? "N";
    console.log(`${s.title ?? arg[0]}: ${r.denklem} denklem, ${r.unknowns.length} bilinmeyen

CEVAPLAR`);
    for (const q of r.cevap) console.log(`  ${q.name} = ${sayi(q.value, 4)} ${q.unit ?? ""}`);
    console.log(`
BÜTÜN BİLİNMEYENLER (${b})`);
    for (const u of r.unknowns) console.log(`  ${u.key.padEnd(10)} ${etiket(u).padEnd(8)} ${sayi(u.value, 3)}`);
    if (!r.belirsiz.length) {
      console.log("\nÇÖZÜM YOLU");
      const T = [];
      for (const a of yol(s, r).adim) {
        const bil = bilinenler(r, T);
        T.push(a.t);
        console.log(`  ${cisimAdi(s, a.k)}, ${denklemAdi(s, a.eq, a.nokta)}:  ${yazi(a.t, bil)}   ${a.bulunan.length ? a.bulunan.map((k) => etiket(r.unknowns.find((u) => u.key === k)) + " = " + sayi(r.scope[k])).join(", ") : "(sonraki denklemle birlikte çözülür)"}`);
      }
      const bos = r.denklem - r.unknowns.length;
      if (bos > 0) console.log(`  Not: ${bos} denklem fazladan: bir parça, yük etkimeyen bir yönde serbest (kendi ekseninde dönme ya da paralel çubuklarla yana kayma). Şekil de böyleyse sorun değil; değilse eksik bir mesnet vardır.`);
    }
    for (const d of s.diagrams ?? []) {
      const q = diyagram(s, r, d), m = q.pts.reduce((a, p) => Math.abs(p.M) > Math.abs(a.M) ? p : a);
      console.log(`
DİYAGRAM ${d.body}: |M| en büyük ${sayi(Math.abs(m.M), 3)}, x = ${sayi(m.x, 3)}`);
    }
    if (not.length) console.log("\nNOTLAR\n  " + not.join("\n  "));
    console.log(sorun.length ? "\nSORUN VAR\n  " + sorun.join("\n  ") : "\nTAMAM: denge sağlanıyor ve çözüm tek. Bu, şeklin doğru okunduğunu kanıtlamaz.");
    process.exitCode = sorun.length ? 1 : 0;
  } else if (komut === "hazirla" && arg[1]) {
    const sec = { model: [], liste: null, foto: null };
    for (let i = 2; i < arg.length; i += 2) {
      const k = arg[i].replace(/^--/, "");
      if (!(k in sec) || !arg[i + 1]) throw Error(`Anlaşılmayan seçenek: ${arg[i]}`);
      k === "model" ? sec.model.push(arg[i + 1]) : sec[k] = arg[i + 1];
    }
    gonder(arg[0], arg[1], sec);
  } else if (komut === "karsilastir" && arg[1]) {
    const [a, b] = arg.slice(0, 2).map((f) => {
      try {
        const q = incele(f), k = q.sorun.filter((x) => !q.r.uyari.includes(x));
        for (const u of q.r.uyari) console.log(`  uyarı (${f}): ${u}`);
        return k.length ? { hata: k[0] } : Object.fromEntries(q.r.cevap.map((c) => [c.name, c.value * olcek(q.s, c)]));
      } catch (e) {
        return { hata: e.message };
      }
    });
    let fark = false;
    if (a.hata || b.hata) {
      fark = true;
      console.log("  1. model:", a.hata ?? "çözüldü", "\n  2. model:", b.hata ?? "çözüldü");
    } else for (const k of /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], z = b[k], m = Math.max(Math.abs(x ?? 0), Math.abs(z ?? 0)), ayni = x !== void 0 && z !== void 0 && Math.abs(Math.abs(x) - Math.abs(z)) <= 0.01 * m + 1e-9, isr = ayni && m > 1e-9 && Math.sign(x) !== Math.sign(z);
      if (!ayni) fark = true;
      console.log(`  ${k}: ${x === void 0 ? "yok" : sayi(x, 3)} | ${z === void 0 ? "yok" : sayi(z, 3)}  ${ayni ? isr ? "aynı büyüklük, işaret farklı (yön kabulünü kontrol et)" : "aynı" : "FARKLI"}`);
    }
    console.log(fark ? "\nFARKLI: şekle dön, iki modelin hangi veriyi farklı okuduğunu bul." : "\nAYNI: iki bağımsız okuma birbirini destekliyor.");
    process.exitCode = fark ? 1 : 0;
  } else if (komut === "gom" && arg[2]) {
    const { s, sorun } = incele(arg[0]);
    if (sorun.length) throw Error(sorun.join("\n"));
    const t = readFileSync(arg[1], "utf8"), k = /(<script type="application\/json" id="gomulu">)null(<\/script>)/;
    if (!k.test(t)) throw Error("Şablonda sahne yeri bulunamadı.");
    writeFileSync(arg[2], t.replace(k, (_, a, b) => a + JSON.stringify(s).replace(/</g, "\\u003c") + b));
    console.log("Yazıldı:", arg[2]);
  } else {
    console.log(YARDIM);
    process.exitCode = 2;
  }
} catch (e) {
  console.error("HATA:", e instanceof SyntaxError ? "JSON okunamadı: " + e.message : e.message);
  process.exitCode = 1;
}
