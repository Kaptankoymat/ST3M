// src/cli.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// src/expression.mjs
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
    if (!m) throw Error(`"${text}": character ${at + 1} was not understood.`);
    t.push(m[1] ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] === "**" ? "^" : m[3] });
  }
  let i = 0;
  const refs = /* @__PURE__ */ new Set();
  const op = (o) => t[i]?.op === o && (i++, true);
  const need2 = (o) => {
    if (!op(o)) throw Error(`"${text}": expected "${o}".`);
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
    if (!k) throw Error(`"${text}" is incomplete.`);
    if ("n" in k) return () => k.n;
    if (k.op === "(") {
      const a = sum();
      need2(")");
      return a;
    }
    if (k.id) {
      if (t[i]?.op === "(") {
        const f = Object.hasOwn(FN, k.id) && FN[k.id];
        if (!f) throw Error(`"${k.id}" is not a known function.`);
        i++;
        const args = [sum()];
        while (op(",")) args.push(sum());
        need2(")");
        return (s) => f(...args.map((a) => a(s)));
      }
      if (k.id === "pi") return () => Math.PI;
      refs.add(k.id);
      return (s) => {
        if (!Object.hasOwn(s, k.id)) throw Error(`"${k.id}" is not defined ("${text}").`);
        return s[k.id];
      };
    }
    throw Error(`"${text}": expected "${k.op}" was not expected.`);
  }
  const run = sum();
  if (i < t.length) throw Error(`"${text}" has something extra at the end.`);
  return { run, refs: [...refs] };
}
function get(text) {
  if (!cache.has(text)) cache.set(text, compile(text));
  return cache.get(text);
}
function evaluate(x, scope = {}) {
  const v = typeof x === "number" ? x : typeof x === "string" ? get(x).run(scope) : NaN;
  if (!Number.isFinite(v)) throw Error(`"${x}" could not be turned into a number.`);
  return v;
}
var variables = (x) => typeof x === "string" ? get(x).refs : [];

// src/solver.mjs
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
var bodyOf = (s, b) => typeof s.bodies[b] === "string" ? { type: s.bodies[b] } : s.bodies[b];
function validate(s) {
  need(s && typeof s === "object", "A scene must be a JSON object.");
  need(s.dim === 2 || s.dim === 3, '"dim" must be 2 or 3.');
  need(s.up === void 0 || ["x", "y", "z"].includes(s.up), '"up" must be x, y or z.');
  need(s.points && Object.keys(s.points).length, '"points" is empty.');
  need(s.bodies && Object.keys(s.bodies).length, '"bodies" is empty.');
  need(Array.isArray(s.connections) && s.connections.length, '"connections" is empty.');
  need(Object.keys(s.points).length <= 120 && s.connections.length <= 150, "The scene is too large.");
  for (const [k, p] of Object.entries(s.points))
    need(Array.isArray(p) && (p.length === s.dim || p.length === 3), `${k} needs ${s.dim} coordinates.`);
  for (const b of Object.keys(s.bodies))
    need(["rigid", "particle"].includes(bodyOf(s, b)?.type), `${b} must be "rigid" or "particle".`);
  const point = (p, w) => need(Array.isArray(p) || Object.hasOwn(s.points, p), `${w}: "${p}" is not a defined point.`);
  const body = (b, w, ground = true) => need(ground && (b === void 0 || b === "ground") || Object.hasOwn(s.bodies, b), `${w}: "${b}" is not a defined body.`);
  const ids = /* @__PURE__ */ new Set();
  for (const c of s.connections) {
    const w = `${c.id ?? "?"} connection`;
    need(typeof c.id === "string" && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(c.id), `A connection id may only contain letters, digits and _: "${c.id}".`);
    need(!ids.has(c.id), `${c.id} is used as an id twice.`);
    ids.add(c.id);
    if (c.type === "rope") {
      need(Array.isArray(c.pulls) && c.pulls.length, `${w}: "pulls" is empty.`);
      for (const p of c.pulls) {
        body(p.body, w);
        point(p.at, w);
        if ("toward" in p) point(p.toward, w);
        else need(Array.isArray(p.dir), `${w}: every pull needs "toward" or "dir".`);
      }
      continue;
    }
    need(["pin", "fixed", "bearing", "roller", "link", "cable", "force", "moment"].includes(c.type), `${w}: "${c.type}" is not a known type.`);
    body(c.a, w, false);
    body(c.b, w);
    if (c.type === "link" || c.type === "cable") {
      point(c.from, w);
      point(c.to, w);
    } else if (c.type !== "moment") point(c.at, w);
    if (c.type === "roller") need(Array.isArray(c.normal), `${w}: "normal" is missing.`);
    if (c.type === "bearing") need(s.dim === 3 && Array.isArray(c.axis), `${w}: a bearing works only in 3D and needs "axis".`);
    if (c.type === "force") need(Array.isArray(c.dir), `${w}: "dir" is missing.`);
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const w = `${l.name ?? i + 1 + ". load"}`;
    body(l.body, w, false);
    if ("w0" in l || "w1" in l) {
      need("w0" in l && "w1" in l && Array.isArray(l.dir), `${w}: a distributed load needs w0, w1 and dir.`);
      point(l.from, w);
      point(l.to, w);
    } else if ("moment" in l) {
      if (l.at !== void 0) point(l.at, w);
    } else {
      need(Array.isArray(l.force), `${w}: needs "force", "size" with "toward", "angle" or "dir", "moment", or distributed load fields.`);
      point(l.at, w);
      need([void 0, true, false].includes(l.cable) || ["number", "string"].includes(typeof l.cable), `${w}: "cable" must be true or a length.`);
    }
  }
  for (const q of s.ask ?? []) if (q.momentOf !== void 0) {
    const w = `Asked quantity "${q.name}"`;
    need(ids.has(q.momentOf) || (s.loads ?? []).some((l) => l.id === q.momentOf), `${w}: "${q.momentOf}" is not a load or connection.`);
    need(q.about !== void 0, `${w}: "about" is missing.`);
    if (Array.isArray(q.about) && typeof q.about[0] === "string" && Object.hasOwn(s.points, q.about[0])) {
      need(q.about.length === 2, `${w}: a line needs two points.`);
      q.about.forEach((p) => point(p, w));
    } else point(q.about, w);
  }
  for (const q of s.ask ?? []) need(q.expr !== void 0 || q.momentOf !== void 0 || ids.has(q.of), `Asked quantity "${q.name}" does not refer to a connection.`);
  for (const [k, g] of Object.entries(s.groups ?? {})) {
    need(Array.isArray(g.bodies) && g.bodies.length, `${k} group has no "bodies".`);
    g.bodies.forEach((b) => body(b, `${k} group`, false));
    need(!Object.hasOwn(s.bodies, k), `${k} is both a body and a group name.`);
  }
  for (const f of s.fbd ?? []) need(f === "*" || Object.hasOwn(s.bodies, f) || Object.hasOwn(s.groups ?? {}, f), `"fbd" contains "${f}", which is not defined.`);
  for (const d of s.diagrams ?? []) {
    need(s.dim === 2, "N-V-M diagrams exist only in 2D scenes.");
    body(d.body, "Diagram", false);
    point(d.from, "Diagram");
    point(d.to, "Diagram");
  }
  return s;
}
function defaults(s) {
  const v = {};
  for (const [k, p] of Object.entries(s.params ?? {})) v[k] = typeof p === "object" ? +p.value : +p;
  return v;
}
function assemble(s, vals) {
  const sc = { g: G, ...vals };
  const num = (x) => evaluate(x, sc);
  const vec = (a) => [num(a[0] ?? 0), num(a[1] ?? 0), num(a[2] ?? 0)];
  const P = Object.fromEntries(Object.entries(s.points).map(([k, p]) => [k, vec(p)]));
  for (const [k, p] of Object.entries(P)) AX.forEach((a, i) => {
    sc[k + "." + a] = p[i];
  });
  const pos = (p) => Array.isArray(p) ? vec(p) : P[p];
  const unknowns = [], knowns = [];
  const D2 = s.dim, M = D2 === 2 ? [2] : [0, 1, 2];
  const pair = (c, r, F, Mo) => {
    const out = [{ body: c.a, r, F, M: Mo }];
    if (c.b && c.b !== "ground") out.push({ body: c.b, r, F: F && mul(F, -1), M: Mo && mul(Mo, -1) });
    return out;
  };
  for (const c of s.connections) {
    const un = (comp, parts) => unknowns.push({ key: c.id + "." + comp, con: c, comp, parts, dim: D2 });
    if (c.type === "pin" || c.type === "fixed" || c.type === "bearing") {
      let dirs = AX.slice(0, D2).map((_, k) => k);
      if (c.type === "bearing") {
        const u = unit(vec(c.axis), `${c.id}: axis is zero.`), k = u.findIndex((x) => Math.abs(x) > 0.999);
        need(k >= 0, `${c.id}: bearing axis must be x, y or z.`);
        dirs = dirs.filter((d) => d !== k);
      }
      for (const k of dirs) un("f" + AX[k], pair(c, pos(c.at), E[k]));
      if (c.type === "fixed") for (const k of M) un("m" + AX[k], pair(c, pos(c.at), null, E[k]));
    } else if (c.type === "roller") un("N", pair(c, pos(c.at), unit(vec(c.normal), `${c.id}: normal is zero.`)));
    else if (c.type === "link" || c.type === "cable") {
      const p = pos(c.from), q = pos(c.to), u = unit(sub(q, p), `${c.id}: both ends are at the same point.`);
      const parts = [{ body: c.a, r: p, F: u }];
      if (c.b && c.b !== "ground") parts.push({ body: c.b, r: q, F: mul(u, -1) });
      un("T", parts);
    } else if (c.type === "rope") un("T", c.pulls.filter((p) => p.body && p.body !== "ground").map((p) => {
      const r = pos(p.at);
      return { body: p.body, r, F: unit("toward" in p ? sub(pos(p.toward), r) : vec(p.dir), `${c.id}: rope direction is zero.`) };
    }));
    else if (c.type === "force") un("F", [{ body: c.a, r: pos(c.at), F: unit(vec(c.dir), `${c.id}: direction is zero.`) }]);
    else if (c.type === "moment") un("M", [{ body: c.a, r: c.at ? pos(c.at) : O, M: unit(vec(c.dir ?? E[2]), `${c.id}: direction is zero.`) }]);
  }
  for (const [i, l] of (s.loads ?? []).entries()) {
    const id = l.id ?? "load" + (i + 1), base = { id, load: l };
    if ("w0" in l) {
      const p = pos(l.from), q = pos(l.to), L = len(sub(q, p)), a = num(l.w0), b = num(l.w1), u = unit(vec(l.dir), `${id}: direction is zero.`);
      const R = (a + b) / 2 * L, t = Math.abs(a + b) < 1e-12 ? 0.5 : (a + 2 * b) / (3 * (a + b));
      knowns.push({ ...base, spread: { p, q, a, b, u }, parts: [{ body: l.body, r: add(p, mul(sub(q, p), t)), F: mul(u, R) }] });
    } else if ("moment" in l) {
      const m = Array.isArray(l.moment) ? vec(l.moment) : [0, 0, num(l.moment)];
      knowns.push({ ...base, parts: [{ body: l.body, r: l.at !== void 0 ? pos(l.at) : null, M: m }] });
    } else knowns.push({ ...base, parts: [{ body: l.body, r: pos(l.at), F: vec(l.force) }] });
  }
  return { P, unknowns, knowns, sc };
}
var coefficient = (t, eq) => eq.k === "F" ? t.F ? t.F[eq.i] : 0 : (t.F ? cross(sub(t.r, eq.o), t.F)[eq.i] : 0) + (t.M ? t.M[eq.i] : 0);
function bodyEquations(s, b, o) {
  const F = AX.slice(0, s.dim).map((_, i) => ({ k: "F", i }));
  return !Array.isArray(b) && bodyOf(s, b).type === "particle" ? F : F.concat((s.dim === 2 ? [2] : [0, 1, 2]).map((i) => ({ k: "M", i, o })));
}
function eliminate(rows, rhs, m) {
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
  const x = Array(m).fill(0), unique = Array(m).fill(false);
  piv.forEach((j, i) => {
    x[j] = A[i][m];
    unique[j] = [...free].every((k) => Math.abs(A[i][k]) < 1e-7);
  });
  const residual = Math.max(0, ...A.slice(r).map((a) => Math.abs(a[m])));
  return { x, unique, rank: r, residual };
}
function solveFixed(s, vals) {
  const sys = assemble(s, vals), { unknowns: U, knowns: K, P } = sys, m = U.length;
  const span_ = Math.max(1e-9, ...Object.values(P).map((p) => len(sub(p, Object.values(P)[0]))));
  const rows = [], rhs = [];
  for (const b of Object.keys(s.bodies)) for (const eq of bodyEquations(s, b, O)) {
    const k = eq.k === "M" ? 1 / span_ : 1, sum = (ps) => ps.reduce((a, t) => a + (t.body === b ? coefficient(t, eq) : 0), 0);
    rows.push(U.map((u) => sum(u.parts) * k * (u.comp[0].toLowerCase() === "m" ? span_ : 1)));
    rhs.push(-K.reduce((a, l) => a + sum(l.parts), 0) * k);
  }
  const { x, unique, rank, residual } = eliminate(rows, rhs, m);
  U.forEach((u, i) => {
    u.value = x[i] * (u.comp[0].toLowerCase() === "m" ? span_ : 1);
    if (Math.abs(u.value) < 1e-10) u.value = 0;
    u.unique = unique[i];
  });
  const norm = Math.max(1e-9, ...rhs.map(Math.abs));
  return { ...sys, rank, equationCount: rows.length, balanced: residual <= norm * 1e-7, residual, vals };
}
function scopeOf(s, r) {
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
function momentOf(s, r, q) {
  const line = Array.isArray(q.about) && typeof q.about[0] === "string" && Object.hasOwn(r.P, q.about[0]), at = (p) => typeof p === "string" ? r.P[p] : [0, 1, 2].map((i) => evaluate(p[i] ?? 0, r.scope)), o = at(line ? q.about[0] : q.about);
  let M = O;
  const take = (t, v) => {
    M = add(M, mul(add(t.F ? cross(sub(t.r, o), t.F) : O, t.M ?? O), v));
  };
  for (const u of r.unknowns) if (u.con.id === q.momentOf) take(u.parts[0], u.value);
  for (const l of r.knowns) if (l.id === q.momentOf) take(l.parts[0], 1);
  if (line) return dot(M, unit(sub(at(q.about[1]), o), `${q.name}: both points of the line are at the same place.`));
  return q.comp ? M[AX.indexOf(q.comp)] : s.dim === 2 ? M[2] : len(M);
}
function solveScene(s, vals = defaults(s)) {
  const G0 = s.solve;
  let v = { ...vals }, r;
  if (G0) {
    const ks = Object.keys(G0.params), eqs = G0.conditions.map((c) => {
      const [l, h, x] = c.split("=");
      need(h !== void 0 && x === void 0, `"${c}" must have the form "left = right".`);
      return [l, h];
    });
    need(ks.length === eqs.length, "The number of unknown dimensions must equal the number of conditions.");
    const f = (X2) => {
      const q = solveFixed(s, { ...vals, ...Object.fromEntries(ks.map((k, i) => [k, X2[i]])) }), sc = scopeOf(s, q);
      return eqs.map(([l, h]) => {
        const a = evaluate(l, sc), b = evaluate(h, sc);
        return (a - b) / Math.max(1e-6, Math.abs(a), Math.abs(b));
      });
    };
    let X = ks.map((k) => evaluate(G0.params[k].guess ?? G0.params[k], { g: G, ...vals })), F = f(X);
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
      const d = eliminate(J, F.map((y) => -y), ks.length).x;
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
    need(nrm(F) < 1e-7, "No position satisfies the condition with these values.");
    ks.forEach((k, i) => {
      v[k] = X[i];
    });
  }
  r = solveFixed(s, v);
  r.vals = v;
  r.undetermined = r.unknowns.filter((u) => !u.unique).map((u) => u.key);
  need(r.balanced, "This system cannot stay in equilibrium under these loads. A support may be missing or a direction may be wrong.");
  r.scope = scopeOf(s, r);
  for (const l of G0 ? Object.entries(G0.params) : []) {
    const [k, p] = l;
    if (typeof p === "object") need((p.min === void 0 || v[k] >= p.min - 1e-9) && (p.max === void 0 || v[k] <= p.max + 1e-9), p.message ?? `${p.label ?? k} is outside its physical limits.`);
  }
  for (const c of s.limits ?? []) need(evaluate(c.expr, r.scope) >= -1e-9, c.message ?? "These values do not fit the geometry.");
  r.answers = (s.ask ?? []).map((q) => q.momentOf !== void 0 ? { ...q, unit: q.unit ?? `${s.units?.force ?? "N"}·${s.units?.length ?? "m"}`, value: momentOf(s, r, q), refs: r.unknowns.filter((u) => u.con.id === q.momentOf).map((u) => u.key) } : { ...q, value: q.expr !== void 0 ? evaluate(q.expr, r.scope) : r.scope[q.of + "." + (q.comp ?? "T")], refs: q.expr !== void 0 ? variables(q.expr) : [q.of + "." + (q.comp ?? "T")] });
  for (const q of r.answers) need(Number.isFinite(q.value), `Asked quantity "${q.name}" could not be computed. Check its "comp" field.`);
  r.warnings = [];
  for (const u of r.unknowns) {
    if ((u.con.type === "cable" || u.con.type === "rope") && u.value < -1e-6) r.warnings.push(`${u.con.name ?? u.con.id}: a cable cannot push, it goes slack with these values.`);
    if (u.con.type === "roller" && !u.con.bothSides && u.value < -1e-6) r.warnings.push(`${u.con.name ?? u.con.id}: a surface cannot pull, contact is lost.`);
  }
  return r;
}
function actionsOn(r, b) {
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
function verify(s, r) {
  let error = 0, norm = 1e-9;
  const o = [1.37, -2.11, s.dim === 3 ? 0.73 : 0];
  for (const b of Object.keys(s.bodies)) for (const eq of bodyEquations(s, b, o)) {
    let t = 0;
    for (const e of actionsOn(r, b)) {
      const q = coefficient(e.t, eq) * e.value;
      t += q;
      norm = Math.max(norm, Math.abs(q));
    }
    error = Math.max(error, Math.abs(t));
  }
  return { ok: error <= norm * 1e-6, error };
}
function diagram(s, r, d) {
  const p = Array.isArray(d.from) ? d.from : r.P[d.from], q = Array.isArray(d.to) ? d.to : r.P[d.to];
  const L = len(sub(q, p)), u = mul(sub(q, p), 1 / L), n = cross(E[2], u);
  const ev = actionsOn(r, d.body).map((e) => {
    need(e.t.r || !e.t.M, 'For a diagram, give the point where the moment acts ("at").');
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

// src/explain.mjs
var AX2 = ["x", "y", "z"];
var formatNumber = (x, n = 2) => {
  const a = Math.abs(x);
  if (a < 1e-9) return "0";
  const d = a >= 100 ? Math.min(n, 1) : a < 0.1 ? 4 : a < 10 ? Math.max(n, 3) : n;
  const t = x.toLocaleString("en-US", { maximumFractionDigits: d });
  return t === "-0" ? "0" : t.replace("-", "−");
};
function symbolOf(u) {
  const c = u.con, L = c.label ?? c.id;
  if (c.type === "pin" || c.type === "fixed" || c.type === "bearing") return u.comp[0] === "m" ? `M_${L}${u.comp[1] === "z" && u.dim !== 3 ? "" : u.comp[1]}` : `${L}_${u.comp[1]}`;
  if (c.label) return c.label;
  if (/^[TFN](_|$)/.test(c.id)) return c.id;
  return { cable: "T_", link: "F_", roller: "N_", rope: "T_", force: "", moment: "" }[c.type] + c.id;
}
var loadLabel = (l, i = 0) => l.label ?? l.id ?? (l.moment !== void 0 ? "M" : "P") + (i || "");
var membersOf = (s, k) => k === "*" ? Object.keys(s.bodies) : s.groups?.[k]?.bodies ?? [k];
var bodiesOf = (s, k) => k === "*" || s.groups?.[k] ? membersOf(s, k) : k;
var bodyName = (s, k) => k === "*" ? "Whole system" : s.groups?.[k]?.label ?? bodyOf(s, k).label ?? (bodyOf(s, k).type === "particle" ? "Joint " + k : k);
function primaryBodies(s) {
  if (s.fbd?.length) return s.fbd;
  const R = Object.keys(s.bodies).filter((b) => bodyOf(s, b).type === "rigid");
  return R.length ? R : Object.keys(s.bodies);
}
var equationName = (s, eq, about) => eq.k === "F" ? `ΣF_${AX2[eq.i]}` : `ΣM_${about ?? "O"}${s.dim === 3 ? "," + AX2[eq.i] : ""}`;
function terms(s, r, k, eq) {
  const m = /* @__PURE__ */ new Map();
  let i = 0;
  for (const e of actionsOn(r, bodiesOf(s, k))) {
    if (!m.has(e.key)) m.set(e.key, { key: e.key, known: !!e.known, title: e.known ? loadLabel(e.load, ++i) : symbolOf(e.u), coef: 0, biggest: 0, sources: [] });
    const t = m.get(e.key);
    t.coef += coefficient(e.t, eq);
    t.sources.push(e);
    t.biggest = Math.max(t.biggest, len(e.t.F ?? e.t.M));
  }
  const top = Math.max(1e-9, ...[...m.values()].filter((t) => !t.known).map((t) => Math.abs(t.coef)));
  const topK = Math.max(1e-9, ...[...m.values()].filter((t) => t.known).map((t) => t.biggest));
  for (const t of m.values()) {
    if (Math.abs(t.coef) < (t.known ? topK : Math.max(1, top)) * 1e-7) t.coef = 0;
    t.sign = Math.sign(t.coef);
  }
  return [...m.values()];
}
function determined(r, equations) {
  const keys = r.unknowns.map((u) => u.key), out = {};
  if (!equations.length) return out;
  const L = Math.max(1e-9, ...equations.flatMap((d) => d.filter((t) => !t.known).map((t) => Math.abs(t.coef))));
  const rows = equations.map((d) => keys.map((k) => (d.find((t) => t.key === k && !t.known)?.coef ?? 0) / L));
  const rhs = equations.map((d) => -d.filter((t) => t.known).reduce((a, t) => a + t.coef, 0) / L);
  const q = eliminate(rows, rhs, keys.length);
  keys.forEach((k, i) => {
    if (q.unique[i]) out[k] = q.x[i];
  });
  return out;
}
function goalsOf(s, r) {
  const keys = new Set(r.unknowns.map((u) => u.key));
  const g = s.goal ?? r.answers.flatMap((q) => q.refs).flatMap((k) => k.endsWith(".mag") ? [...keys].filter((x) => x.startsWith(k.slice(0, -3) + "f")) : [k]);
  return [...new Set(g)].filter((k) => keys.has(k));
}
function momentPoints(s, r, k) {
  const E2 = actionsOn(r, bodiesOf(s, k)), out = [];
  for (const [n, p] of Object.entries(r.P)) if (/^\p{Lu}\d?$/u.test(n) && E2.some((e) => e.t.r && len(sub(e.t.r, p)) < 1e-9)) out.push([n, p]);
  return out;
}
function isValid(t, r) {
  let a = 0, m = 1e-9;
  for (const x of t) {
    const q = x.coef * (x.known ? 1 : r.scope[x.key]);
    a += q;
    m = Math.max(m, Math.abs(q), x.biggest * 1e-3);
  }
  return Math.abs(a) < m * 1e-6;
}
var isParticle = (s, k) => {
  const p = bodiesOf(s, k);
  return !Array.isArray(p) && bodyOf(s, p).type === "particle";
};
function candidates(s, r) {
  const out = [], ks = [.../* @__PURE__ */ new Set([...primaryBodies(s), "*", ...Object.keys(s.groups ?? {}), ...Object.keys(s.bodies)])];
  for (const k of ks) {
    for (const eq of bodyEquations(s, bodiesOf(s, k), [0, 0, 0])) if (eq.k === "F") out.push({ k, eq });
    if (!isParticle(s, k)) {
      for (const [n, p] of momentPoints(s, r, k)) for (const eq of bodyEquations(s, bodiesOf(s, k), p)) if (eq.k === "M") out.push({ k, eq, about: n });
    }
  }
  for (const a of out) a.t = terms(s, r, a.k, a.eq);
  return out.filter((a) => a.t.some((t) => !t.known && t.coef) && isValid(a.t, r));
}
function solutionPath(s, r, start2 = []) {
  const A = candidates(s, r), wanted = goalsOf(s, r), chosen = [];
  let D2 = start2.slice(), found = determined(r, D2);
  const fresh = (a) => a.t.filter((t) => !t.known && t.coef && !(t.key in found));
  const finished = () => wanted.every((k) => k in found);
  for (let i = 0; i < 40 && !finished(); i++) {
    let c = A.map((a) => ({ a, y: fresh(a) })).filter((x) => x.y.length);
    if (!c.length) break;
    const unique = c.filter((x) => x.y.length === 1);
    let batch = null;
    if (unique.length) {
      const h = unique.find((x) => wanted.includes(x.y[0].key));
      batch = [(h ?? unique.sort((p, q) => p.a.t.filter((t) => t.coef).length - q.a.t.filter((t) => t.coef).length)[0]).a];
    } else {
      c.sort((p, q) => p.y.length - q.y.length);
      c = c.slice(0, 40);
      out: for (let i1 = 0; i1 < c.length; i1++) for (let i2 = i1 + 1; i2 < c.length; i2++) {
        const b2 = determined(r, [...D2, c[i1].a.t, c[i2].a.t]);
        if (Object.keys(b2).length > Object.keys(found).length) {
          batch = [c[i1].a, c[i2].a];
          break out;
        }
      }
      if (!batch) batch = [c[0].a];
    }
    for (const a of batch) {
      D2.push(a.t);
      const before = found;
      found = determined(r, D2);
      chosen.push({ ...a, solvedKeys: Object.keys(found).filter((k) => !(k in before)) });
    }
  }
  for (let i = chosen.length - 1; i >= 0; i--) {
    const b2 = determined(r, [...start2, ...chosen.filter((_, j) => j !== i).map((a) => a.t)]);
    if (wanted.every((k) => k in b2)) chosen.splice(i, 1);
  }
  let b = determined(r, start2);
  chosen.forEach((a, i) => {
    const n = determined(r, [...start2, ...chosen.slice(0, i + 1).map((x) => x.t)]);
    a.solvedKeys = Object.keys(n).filter((k) => !(k in b));
    b = n;
  });
  return { steps: chosen, complete: wanted.every((k) => k in b), wanted };
}
function equationText(t, found = {}) {
  const p = [];
  let K = 0;
  for (const x of t) {
    if (!x.coef) continue;
    if (x.known) {
      K += x.coef;
      continue;
    }
    const a = Math.abs(x.coef), one = Math.abs(a - 1) < 1e-9;
    p.push(`${x.coef < 0 ? "− " : p.length ? "+ " : ""}${one ? "" : formatNumber(a, 3) + "·"}${x.title}${x.key in found ? ` (${formatNumber(found[x.key])})` : ""}`);
  }
  if (Math.abs(K) > 1e-9) p.push(`${K < 0 ? "− " : p.length ? "+ " : ""}${formatNumber(Math.abs(K))}`);
  return p.join(" ") + " = 0";
}

// src/parts.mjs
var parts_default = {
  crate: [{ tube: [[0, 0], [0, -0.15]], r: 0.012, c: "steel" }, { box: [0, -0.4], size: [0.6, 0.5, 0.5], c: "wood" }, { box: [0, -0.4, 0.26], size: [0.62, 0.07, 0.02], c: "orange" }],
  motor: [{ tube: [[0, 0], [0, -0.2]], r: 0.012, c: "steel" }, { box: [0, -0.42], size: [0.5, 0.32, 0.34], c: "navy" }, { box: [0, -0.23], size: [0.3, 0.08, 0.24], c: "steel" }, { cyl: [[0.25, -0.42], [0.36, -0.42]], r: 0.1, c: "light" }],
  bucket: [{ tube: [[-0.16, -0.3], [0, 0], [0.16, -0.3]], r: 0.01, c: "steel" }, { cyl: [[0, -0.3], [0, -0.62]], r: 0.17, c: "blue" }],
  lamp: [{ tube: [[0, 0], [0, -0.2]], r: 0.01, c: "steel" }, { cone: [[0, -0.38], [0, -0.18]], r: 0.17, c: "orange" }, { ball: [0, -0.39], r: 0.055, c: "#ffe9a8" }],
  person: [{ tube: [[0, 0.06], [0, 0.75]], r: 0.08, c: "navy" }, { tube: [[0, 0.75], [0, 1.25]], r: 0.11, c: "orange" }, { ball: [0, 1.5], r: 0.13, c: "#e8b98f" }]
};

// src/memory.mjs
var LIFETIME = { fresh: 3, warm: 10 };
var PERMANENT_USES = 2;
var ARCHIVE_SIZE = 200;
var emptyLibrary = () => ({ counter: 0, lastId: null, active: [], archive: [] });
var isObject = (x) => x && typeof x === "object" && !Array.isArray(x);
var without = (x, keys) => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k)));
function merge(x, y, paths) {
  if (paths === "params") {
    const o = { ...x };
    for (const [k, v] of Object.entries(y)) {
      if (v === null) {
        delete o[k];
        continue;
      }
      const p = isObject(o[k]) ? { ...o[k], ...isObject(v) ? v : { value: v } } : v;
      if (isObject(p) && p.min !== void 0) {
        p.min = Math.min(p.min, p.value);
        p.max = Math.max(p.max, p.value);
      }
      o[k] = p;
    }
    return o;
  }
  if (isObject(x) && isObject(y)) {
    const o = { ...x };
    for (const [k, v] of Object.entries(y)) if (v === null) delete o[k];
    else o[k] = merge(x[k], v, paths ? paths + "." + k : k);
    return o;
  }
  const an = { connections: "id", loads: "id", ask: "name" }[paths];
  if (an && Array.isArray(x) && Array.isArray(y)) {
    const o = x.map((e) => structuredClone(e));
    for (const e of y) {
      const i = o.findIndex((q) => q[an] === e[an]);
      if (e.remove) {
        if (i >= 0) o.splice(i, 1);
      } else if (i >= 0) o[i] = "size" in o[i] && "force" in e && !("size" in e) ? { ...without(o[i], ["size", "toward", "angle", "dir"]), ...e } : "type" in e && e.type !== o[i].type || "force" in e && !("force" in o[i]) || "w0" in e && !("w0" in o[i]) ? e : { ...o[i], ...e };
      else o.push(e);
    }
    return o;
  }
  return structuredClone(y);
}
function mergeScene(a, b) {
  const { question, given, assumptions, image, base, ...rest } = a, { base: _, ...diff } = b;
  return merge(rest, diff, "");
}
function joinPieces(pieces) {
  let s = {};
  for (const { order, done, ...b } of [...pieces].sort((a, b2) => a.order - b2.order)) s = merge(s, b, "");
  return s;
}
function expandParts(s) {
  if (!JSON.stringify(s).includes('"part"')) return s;
  const openScene = (library) => library.flatMap((q2) => {
    if (!q2?.part) return [q2];
    const P = Object.hasOwn(s.parts ?? {}, q2.part) && s.parts[q2.part] || Object.hasOwn(parts_default, q2.part) && parts_default[q2.part];
    if (!Array.isArray(P)) throw Error(`"${q2.part}" is not a known part.`);
    const at = typeof q2.at === "string" ? ["x", "y", "z"].map((e) => `${q2.at}.${e}`) : [0, 1, 2].map((i) => q2.at?.[i] ?? 0), k = q2.scale ?? 1;
    const up = s.dim === 3 ? s.up ?? "z" : "y", extra = (v) => ({ x: [v[1], v[2] ?? 0, v[0]], y: [v[0], v[1], v[2] ?? 0], z: [v[0], v[2] ?? 0, v[1]] })[up];
    const pointExpr = (v) => {
      if (!Array.isArray(v)) throw Error(`"${q2.part}" must use plain numeric coordinates.`);
      return extra([q2.flip ? `-(${v[0]})` : v[0], v[1], v[2]]).map((x, i) => `(${at[i]})+(${x})*(${k})`);
    };
    return P.map((e) => {
      const o = { ...e };
      for (const a of ["bar", "cyl", "tube", "cone", "plate"]) if (e[a]) o[a] = e[a].map(pointExpr);
      for (const a of ["ball", "disk", "box"]) if (e[a]) o[a] = pointExpr(e[a]);
      for (const a of ["r", "w"]) if (e[a] !== void 0) o[a] = `(${e[a]})*(${k})`;
      if (e.size) o.size = extra(e.size).map((x) => `(${x})*(${k})`);
      if (e.axis) o.axis = extra(e.axis);
      return o;
    });
  });
  const q = { ...s, bodies: Object.fromEntries(Object.entries(s.bodies ?? {}).map(([k, b]) => [k, isObject(b) && b.shape ? { ...b, shape: openScene(b.shape) } : b])) };
  if (s.scenery) q.scenery = openScene(s.scenery);
  return q;
}
function usedParts(s) {
  const o = /* @__PURE__ */ new Set(), walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (isObject(x)) {
      if (typeof x.part === "string") o.add(x.part);
      Object.values(x).forEach(walk);
    }
  };
  walk(s.bodies);
  walk(s.scenery);
  return [...o];
}
function summary(s) {
  const T = { pin: "pin", roller: "roller/contact", fixed: "fixed", bearing: "bearing", link: "member", cable: "cable", rope: "rope", force: "unknown force", moment: "unknown moment" }, n = {};
  for (const c of s.connections) {
    const t = c.spring ? "spring" : T[c.type];
    n[t] = (n[t] ?? 0) + 1;
  }
  const b = Object.keys(s.bodies), names = b.map((k) => bodyOf(s, k).label ?? k);
  const spread = (s.loads ?? []).filter((l) => "w0" in l).length, point = (s.loads ?? []).length - spread;
  return `${s.dim}D, ${b.length > 4 ? b.length + " bodies" : names.join(" + ")}; ${Object.entries(n).map(([t, k]) => k > 1 ? `${k} × ${t}` : t).join(", ")}; ${[point && `${point} load${point > 1 ? "s" : ""}`, spread && `${spread} distributed load${spread > 1 ? "s" : ""}`].filter(Boolean).join(", ")}`.slice(0, 160);
}
function advance(library, event) {
  const L = { ...emptyLibrary(), ...structuredClone(library ?? {}) };
  if (L.lastId === event.id) {
    for (const y of event.fresh) {
      const e = L.active.find((q) => q.id === y.id);
      if (e) Object.assign(e, { title: y.title, summary: y.summary });
      else if (!L.archive.some((q) => q.id === y.id)) L.active.push({ ...y, stage: "fresh", expires: L.counter + LIFETIME.fresh });
    }
    return L;
  }
  L.counter++;
  L.lastId = event.id;
  const n = L.counter, dropped = L.active.filter((e) => e.stage !== "permanent" && n > e.expires);
  L.active = L.active.filter((e) => !dropped.includes(e));
  L.archive.push(...dropped.map(({ id, title, kind, summary: summary2 }) => ({ id, title, kind, summary: summary2 })));
  for (const id of /* @__PURE__ */ new Set([...event.used, ...event.fresh.filter((y) => [...L.active, ...L.archive].some((e) => e.id === y.id)).map((y) => y.id)])) {
    let e = L.active.find((q) => q.id === id);
    if (!e) {
      const i = L.archive.findIndex((q) => q.id === id);
      if (i < 0) continue;
      e = { ...L.archive.splice(i, 1)[0], stage: "fresh" };
      L.active.push(e);
    }
    if (e.stage === "fresh") Object.assign(e, { stage: "warm", expires: n + LIFETIME.warm, uses: 0 });
    else if (e.stage === "warm" && ++e.uses >= PERMANENT_USES) {
      e.stage = "permanent";
      delete e.expires;
      delete e.uses;
    }
  }
  for (const y of event.fresh) if (![...L.active, ...L.archive].some((e) => e.id === y.id)) L.active.push({ ...y, stage: "fresh", expires: n + LIFETIME.fresh });
  const order = { permanent: 0, warm: 1, fresh: 2 };
  L.active.sort((a, b) => order[a.stage] - order[b.stage]);
  L.archive = L.archive.slice(-ARCHIVE_SIZE);
  return L;
}

// src/shorthand.mjs
var AXES = ["x", "y", "z"];
var list = (x) => Array.isArray(x) ? x : [];
var coordinates = (p) => typeof p === "string" ? AXES.map((a) => `${p}.${a}`) : [0, 1, 2].map((i) => p?.[i] ?? 0);
function expandShorthand(s) {
  if (!s || typeof s !== "object") return s;
  const n = s.dim === 3 ? 3 : 2, between = (p, q) => {
    const a = coordinates(p), b = coordinates(q);
    return b.slice(0, n).map((x, i) => `(${x})-(${a[i]})`);
  };
  const length = (d) => `sqrt(${d.map((x) => `(${x})^2`).join("+")})`;
  const direction = (d) => d && !Array.isArray(d) && typeof d === "object" && d.to !== void 0 ? between(d.from, d.to) : d;
  const o = { ...s };
  if (s.pulleys || list(s.connections).some((c) => c?.path)) ropes(o);
  if (o.loads) o.loads = list(o.loads).map((l) => {
    if (l?.size === void 0) return l?.dir ? { ...l, dir: direction(l.dir) } : l;
    if (l.angle !== void 0) return { ...l, force: [`(${l.size})*cos(${l.angle})`, `(${l.size})*sin(${l.angle})`] };
    const d = l.toward !== void 0 ? between(l.at, l.toward) : direction(l.dir);
    if (!Array.isArray(d)) return l;
    return { ...l, force: d.map((x) => `(${l.size})*(${x})/${length(d)}`), ...l.toward !== void 0 && l.cable === true ? { cable: length(d), anchored: true } : {} };
  });
  if (o.connections) o.connections = list(o.connections).map((c) => {
    const q = { ...c };
    for (const k of ["dir", "normal", "axis"]) if (c?.[k]) q[k] = direction(c[k]);
    return q;
  });
  if (s.dims) o.dims = list(s.dims).map((d) => {
    if (typeof d !== "string") return d;
    const [from, to] = d.split("-").map((x) => x.trim());
    if (to) return { from, to };
    const [p, a] = from.split("."), i = AXES.indexOf(a);
    if (i < 0) return d;
    return { from: coordinates(p).map((x, k) => k === i ? 0 : x).slice(0, n), to: p };
  });
  return o;
}
function ropes(o) {
  const P = o.pulleys ?? {}, bodies = { ...o.bodies }, connections = [], pins = [], loads = [...list(o.loads)], nameOf = (b) => bodies[b]?.label ?? b;
  for (const [k, p] of Object.entries(P)) {
    const at = p.at ?? k, on = [p.on ?? "ground"].flat(), pin = { type: "pin", at };
    bodies[k] = { type: "rigid", label: p.label ?? "Pulley " + k, shape: [{ disk: at, r: p.r, w: `(${p.r})*0.25`, c: p.c ?? "light" }] };
    if (on.length > 1) {
      const id = "pin_" + k;
      bodies[id] = { type: "particle", label: "Pin " + k };
      on.forEach((b, i) => pins.push({ ...pin, id: `${k}_${b}`, a: b, b: id, label: k + "'".repeat(i), name: `Pin ${k} on ${nameOf(b)}` }));
      pins.push({ ...pin, id: k, a: k, b: id, label: "P" + k, name: `Pin ${k} on the pulley` });
    } else pins.push(on[0] === "ground" ? { ...pin, id: k, a: k, name: `Pin of pulley ${k}`, ...p.side ? { side: p.side } : {} } : { ...pin, id: k, a: on[0], b: k, name: `Pin ${k} (pulley)` });
  }
  for (const c of list(o.connections)) {
    if (!c?.path) {
      connections.push(c);
      continue;
    }
    if (o.dim === 3) throw Error(`${c.id}: "path" works only in 2D; write "pulls" instead.`);
    const { path, ...rope } = c, node = path.map((q) => {
      if (q.over !== void 0) {
        const p = P[q.over];
        if (!p) throw Error(`${c.id}: "${q.over}" is not in "pulleys".`);
        if (!["cw", "ccw"].includes(q.turn)) throw Error(`${c.id}: the rope turns "cw" or "ccw" around pulley ${q.over}.`);
        return { body: q.over, c: coordinates(p.at ?? q.over), centre: p.at ?? q.over, r: p.r, s: q.turn === "cw" ? -1 : 1 };
      }
      return q.weight !== void 0 ? { weight: q } : { body: q.body ?? "ground", name: q.at, c: coordinates(q.at) };
    });
    node.forEach((n, i) => {
      if (!n.weight) return;
      const first = i === 0, m = node[first ? 1 : i - 1], q = n.weight, key = q.id ?? "load_" + c.id, r = m?.r ?? 0.1, name = q.name ?? "Suspended object";
      if (!m?.c) throw Error(`${c.id}: a weight hangs from a pulley or a point.`);
      n.body = key;
      n.c = [m.r === void 0 ? m.c[0] : `(${m.c[0]})${(first ? m.s : -m.s) > 0 ? "+" : "-"}(${m.r})`, `(${m.c[1]})-(${q.drop ?? `3*(${r})`})`];
      bodies[key] = { type: "particle", label: name, shape: [{ box: [n.c[0], `(${n.c[1]})-(${r})*0.6`], size: [1, 1, 1].map(() => `(${r})*1.2`), c: "orange" }] };
      loads.push({ id: q.load ?? "W", name: `Weight of the ${name.toLowerCase()}`, label: q.load ?? "W", body: key, at: n.c, force: [0, `-(${q.weight})`], hang: true });
    });
    const pulls = [], wraps = [];
    node.slice(1).forEach((b, i) => {
      const a = node[i], dx = `((${b.c[0]})-(${a.c[0]}))`, dy = `((${b.c[1]})-(${a.c[1]}))`, reach = (n) => n.r === void 0 ? "0" : `${n.s < 0 ? "-" : ""}(${n.r})`;
      const t = `(atan2(${dy},${dx})-asin((${reach(b)}-(${reach(a)}))/sqrt(${dx}^2+${dy}^2)))`, touch = (n) => n.r === void 0 ? n.name ?? n.c.slice(0, 2) : [`(${n.c[0]})+(${reach(n)})*sin(${t})`, `(${n.c[1]})-(${reach(n)})*cos(${t})`];
      const p = touch(a), q = touch(b);
      pulls.push({ body: a.body, at: p, toward: q }, { body: b.body, at: q, toward: p });
      a.out = p;
      b.in = q;
    });
    for (const n of node) if (n.r !== void 0 && n.in && n.out) wraps.push({ c: n.centre, r: n.r, s: n.s, from: n.in, to: n.out });
    connections.push({ ...rope, pulls, wraps });
  }
  connections.push(...pins);
  Object.assign(o, { bodies, connections, loads });
  delete o.pulleys;
}

// src/cli.mjs
var [, , command, ...arg] = process.argv;
var readJson = (f) => JSON.parse(readFileSync(f, "utf8"));
var HELP = `Usage:
  node statics.mjs start [folder]                Get the current version and print everything needed to write a scene
  node statics.mjs prepare scene-list|scene.json folder [--library library.json] [--model model.json]... [--photo url]
                                                 Apply differences, validate, write the documents to send and the new library
  node statics.mjs check scene.json              Validate, solve and print the solution path
  node statics.mjs compare a.json b.json         Compare the answers of two independent models
  node statics.mjs embed scene.json template.html out.html    Embed the scene in a single-file page`;
function inspect(f, raw = readJson(f)) {
  if (raw.base) throw Error("This file only holds differences. Run prepare first, then pass the full-scene.json it writes.");
  const s = expandParts(validate(expandShorthand(raw))), r = solveScene(s), problems = [], not = [];
  if (r.undetermined.length) problems.push(`No unique solution: ${r.undetermined.join(", ")} cannot be determined. There may be an extra support or a missing pin.`);
  if (!verify(s, r).ok) problems.push("The independent equilibrium check failed.");
  problems.push(...r.warnings);
  if (!s.ask?.length) problems.push('"ask" is empty: add the quantities the problem asks for.');
  if (!s.given?.length) not.push('"given" is missing: the student cannot compare the data you read with the figure.');
  for (const l of s.loads ?? []) if (l.force && !l.cable && /cable|rope|cord|chain|wire/i.test(l.name ?? "")) not.push(`"${l.name}" sounds like a rope but none is drawn. If the figure shows one, add "cable": true to the load.`);
  const usedNames = /* @__PURE__ */ new Set();
  const walk = (x) => {
    if (typeof x === "string") usedNames.add(x);
    else if (x && typeof x === "object") Object.values(x).forEach(walk);
  };
  for (const k of ["bodies", "connections", "loads", "dims", "angles", "scenery", "diagrams", "labels"]) walk(s[k]);
  const empty = Object.keys(s.points).filter((p) => !usedNames.has(p));
  if (empty.length) not.push(`Unused point: ${empty.join(", ")}`);
  const v0 = defaults(s);
  for (const [k, p] of Object.entries(s.params ?? {})) if (typeof p === "object" && p.min !== void 0) {
    if (!(p.min <= p.value && p.value <= p.max)) problems.push(`${k}: value is outside min-max.`);
    for (const v of [p.min, p.max]) try {
      const q = solveScene(s, { ...v0, [k]: v });
      if (q.warnings.length) not.push(`${k}=${v}: ${q.warnings[0]} (you may narrow the range)`);
    } catch (e) {
      not.push(`${k}=${v}: ${e.message} (you may narrow the range)`);
    }
  }
  for (const d of s.diagrams ?? []) diagram(s, r, d);
  return { s, r, problems, not };
}
var FORCE_UNITS = { N: 1, kN: 1e3, MN: 1e6 };
var LENGTH_UNITS = { m: 1, cm: 0.01, mm: 1e-3 };
function unitScale(s, c) {
  if (c.expr !== void 0 && !/^\s*\w+\.\w+\s*$/u.test(c.expr)) return 1;
  const k = c.comp ?? c.expr?.split(".")[1]?.trim() ?? "T", m = c.momentOf !== void 0 || k === "M" || /^m[xyz]$/.test(k);
  return (FORCE_UNITS[s.units?.force ?? "N"] ?? 1) * (m ? LENGTH_UNITS[s.units?.length ?? "m"] ?? 1 : 1);
}
function locate(f, fits) {
  const m = readFileSync(f, "utf8"), candidate = [];
  const tryParse = (x) => {
    try {
      candidate.push(JSON.parse(x));
    } catch {
    }
  };
  tryParse(m);
  if (!candidate.length) {
    for (const l of m.split("\n")) if (l.trim().startsWith("{")) tryParse(l);
  }
  if (!candidate.length) tryParse(m.slice(m.indexOf("{"), m.lastIndexOf("}") + 1));
  const walk = (x) => {
    if (!x || typeof x !== "object") return null;
    if (fits(x)) return x;
    if (typeof x.json === "string") {
      const y = walk(JSON.parse(x.json));
      if (y) return y;
    }
    for (const v of Object.values(x)) {
      const y = walk(v);
      if (y) return y;
    }
    return null;
  };
  for (const a of candidate) {
    const y = walk(a);
    if (y) return y;
  }
  return null;
}
function readDraft(f) {
  const rows = [], walk = (x) => {
    if (!x || typeof x !== "object") return;
    if (x.data && typeof x.data === "object" && /^\d/.test(x.id ?? "")) rows.push(x);
    else Object.values(x).forEach(walk);
  };
  const m = readFileSync(f, "utf8");
  let whole;
  try {
    whole = JSON.parse(m);
    walk(whole);
  } catch {
    for (const l of m.split("\n")) if (l.trim().startsWith("{")) try {
      walk(JSON.parse(l));
    } catch {
    }
  }
  if (rows.length) return { diff: joinPieces(rows.map((x) => ({ ...x.data, order: parseFloat(x.id) }))), live: true };
  if (!whole) throw Error("No scene or live part found in the file.");
  return { diff: whole, live: false };
}
function prepare(draftPath, folder, opts) {
  const { diff, live } = readDraft(draftPath), pool = /* @__PURE__ */ new Map(), here = dirname(fileURLToPath(import.meta.url));
  mkdirSync(folder, { recursive: true });
  const take = (f) => {
    const m = locate(f, (x) => x.bodies && x.connections || x.part && x.title);
    if (m) pool.set(m.part ? "part-" + m.title : m.id, m);
  };
  for (const d of [join(here, "../examples"), join(here, "../../examples")]) if (existsSync(d)) {
    for (const f of readdirSync(d)) if (f.endsWith(".json")) take(join(d, f));
  }
  for (const f of readdirSync(folder)) if (/^model-.*\.json$/.test(f)) take(join(folder, f));
  opts.model.forEach(take);
  if (live && diff.base) throw Error('"base" cannot be used in live parts. Write the differences to scene.json and pass that file instead.');
  let s = diff, inherited = [];
  if (diff.base) {
    const b = pool.get(diff.base);
    if (!b) throw Error(`"${diff.base}" model not found. Save the document model/${diff.base} from the memory page to a file and pass it with --model.`);
    if (!diff.id || diff.id === diff.base) throw Error('Give the new scene its own "id".');
    if (!diff.title) throw Error('Give the new scene a "title".');
    s = mergeScene(b, diff);
    const value = (p) => typeof p === "object" ? p.value : p, fp = diff.params ?? {};
    inherited = [
      ...Object.entries(s.params ?? {}).filter(([k]) => !(k in fp)).map(([k, p]) => `${p.label ?? k} = ${value(p)} ${p.unit ?? ""}`.trim()),
      ...Object.entries(s.points).filter(([k, p]) => !(k in (diff.points ?? {})) && p.some((x) => typeof x === "number" ? x !== 0 : /\d/.test(x))).map(([k, p]) => `${k} (${p.join("; ")})`),
      ...(s.loads ?? []).filter((l) => !(diff.loads ?? []).some((q) => q.id === l.id)).map((l) => `${l.name ?? l.id}: ${JSON.stringify(l.size !== void 0 ? [l.size, l.toward ?? l.angle ?? l.dir] : l.force ?? l.moment ?? [l.w0, l.w1])}`),
      ...s.connections.filter((c) => !(diff.connections ?? []).some((q) => q.id === c.id)).map((c) => `${c.name ?? c.id} [${c.type}]`)
    ];
  }
  const pk = usedParts(s);
  for (const p of pk) if (!s.parts?.[p] && !parts_default[p]) {
    const m = pool.get("part-" + p);
    if (!m) throw Error(`"${p}" part not found. Define it under "parts" or pass the document model/part-${p} with --model.`);
    s = { ...s, parts: { ...s.parts, [p]: m.part } };
  }
  if (!/^[a-z0-9-]{1,60}$/.test(s.id ?? "")) throw Error('"id" must be short, lowercase ASCII: "crane-arm".');
  const { r, problems, not } = inspect(null, s);
  if (problems.length) return console.log("PROBLEM\n  " + [...problems, ...not].join("\n  ")), process.exitCode = 1;
  if (opts.photo) s = { ...s, image: opts.photo };
  const write = (title, x) => {
    const f = join(folder, title);
    writeFileSync(f, JSON.stringify(x));
    return f;
  }, is = [];
  write("full-scene.json", s);
  const pageDocs = live ? opts.photo ? [["scene/90", write("photo.json", { image: opts.photo })]] : [] : [["scene/1", write("piece.json", { ...s, fbd: s.fbd ?? primaryBodies(s), done: true })]];
  const fresh = [], { image, ...clean } = s;
  if (!diff.base) {
    fresh.push({ id: s.id, title: s.title ?? s.id, kind: "model", summary: summary(s) });
    is.push(["model/" + s.id, write(`model-${s.id}.json`, { json: JSON.stringify(clean) })]);
  }
  for (const [p, d] of Object.entries(diff.parts ?? {})) if (pk.includes(p)) {
    fresh.push({ id: "part-" + p, title: p, kind: "part", summary: `${d.length} drawing items` });
    is.push(["model/part-" + p, write(`model-part-${p}.json`, { json: JSON.stringify({ title: p, part: d }) })]);
  }
  const L = advance(opts.library ? locate(opts.library, (x) => Array.isArray(x.active)) : emptyLibrary(), { id: s.id, used: [diff.base, ...pk.filter((p) => !diff.parts?.[p]).map((p) => "part-" + p)].filter(Boolean), fresh });
  write("library.json", L);
  is.push(["memory/library", write(`library-${s.id}.json`, L)]);
  console.log(`OK: ${s.title}`);
  for (const q of r.answers) console.log(`  ${q.name} = ${formatNumber(q.value, 4)} ${q.unit ?? ""}`);
  if (inherited.length) console.log(`
CARRIED OVER FROM THE OLD MODEL, check each one against the new figure:
  ${inherited.join("\n  ")}`);
  if (diff.base && JSON.stringify(pool.get(diff.base).units ?? {}) !== JSON.stringify(s.units ?? {})) console.log("\nWARNING: units differ from the old model. Convert every inherited load and dimension.");
  if (not.length) console.log("\nNOTES\n  " + not.join("\n  "));
  console.log("\nWHAT THE MODEL SAYS, compare it with the figure");
  for (const l of r.knowns) {
    const t = l.parts[0], v = t.F ?? t.M;
    console.log(`  ${l.load.name ?? l.id}: ${formatNumber(len(v), 4)}, direction (${v.slice(0, s.dim === 2 && t.F ? 2 : 3).map((x) => formatNumber(x / (len(v) || 1), 3)).join("; ")})${t.r ? `, at (${t.r.slice(0, s.dim).map((x) => formatNumber(x, 3)).join("; ")})` : ""}`);
  }
  for (const u of new Set(r.unknowns.map((u2) => u2.con))) {
    const q = r.unknowns.filter((x) => x.con === u);
    console.log(`  ${u.name ?? u.id} [${u.type}]: ${q.map((x) => `${symbolOf(x)} = ${formatNumber(+x.value.toPrecision(5), 3)} ${s.units?.force ?? "N"}${x.comp[0].toLowerCase() === "m" ? "·" + (s.units?.length ?? "m") : ""}`).join(", ")}`);
  }
  const printDocs = (q) => q.forEach(([p, f]) => console.log(`  ${p}  ←  ${f}`));
  if (pageDocs.length) {
    console.log("\nWRITE TO THE PROBLEM PAGE");
    printDocs(pageDocs);
  }
  console.log("\nWRITE TO THE MEMORY PAGE IN ONE CALL (pass the version of documents that exist)");
  printDocs(is);
}
function start(folder = "st3m-latest") {
  const own = join(dirname(fileURLToPath(import.meta.url)), ".."), git = (...a) => spawnSync("git", a, { timeout: 15e3, stdio: "ignore" });
  existsSync(join(folder, ".git")) ? git("-C", folder, "pull", "-q", "--ff-only") : git("clone", "-q", "--depth", "1", "https://github.com/Kaptankoymat/ST3M.git", folder);
  const latest = join(folder, "skills/statics-workshop"), S = existsSync(join(latest, "SKILL.md")) ? latest : own, text = (f) => readFileSync(join(S, f), "utf8");
  console.log(`FILES: ${resolve(S)}${S === own ? "  (no connection to the repository, using the installed copy)" : ""}`);
  if (S !== own && existsSync(join(own, "assets/statics-workshop.html"))) console.log(readFileSync(join(own, "assets/statics-workshop.html"), "utf8") === text("assets/statics-workshop.html") ? "PAGE IS CURRENT: the page you published from the installed copy can stay." : `PAGE IS OLDER THAN THE REPOSITORY: publish ${resolve(S, "assets/statics-workshop.html")} to the page you just created, together with your next step.`);
  const rules = (x) => x.replace(/^---[\s\S]*?\n---\s*/, "").trim().split("\n"), had = new Set(existsSync(join(own, "SKILL.md")) ? rules(readFileSync(join(own, "SKILL.md"), "utf8")) : []), fresh = [];
  let head = "";
  for (const l of had.size ? rules(text("SKILL.md")) : []) {
    if (l.startsWith("#")) head = l;
    if (l.trim() && !had.has(l)) {
      if (head && l !== head) fresh.push(head);
      head = "";
      fresh.push(l);
    }
  }
  if (fresh.length) console.log(fresh.join("\n").length < 7e3 ? `
THE RULES CHANGED. These lines are new or replace the ones you were given:

${fresh.join("\n")}` : `
THE RULES CHANGED A LOT. Read ${resolve(S, "SKILL.md")} before you go on and follow it instead of the text you were given.`);
  for (const f of ["statics-workshop.html", "memory.html"]) {
    const t = text("assets/" + f), out = [...new Set(t.match(/(?:src|href)="https?:[^"]+|\b(?:fetch|sendBeacon|importScripts)\([^)]{0,40}|new (?:WebSocket|XMLHttpRequest)\b/g) ?? [])];
    console.log(`PAGE: assets/${f}, ${Math.round(t.length / 1024)} KB, built from src/ in the repository. ${out.length ? "Loads from outside: " + out.join(", ") : "Loads nothing from outside."}`);
  }
  console.log(`
AFTER THE LAST PIECE: node "${resolve(S, "scripts/statics.mjs")}" prepare SCENE-LIST-FILE work --library LIBRARY-FILE`);
  const [now, later] = text("references/connection.md").split("## How does the memory work?");
  console.log(`
${now.trim()}
${later ? "\nHow the memory counts, what the student is looking at, and working without a publishing tool: references/connection.md, only when you need it.\n" : ""}
${text("references/scene-language.md")}`);
}
try {
  if (command === "start") start(arg[0]);
  else if (command === "check" && arg[0]) {
    const { s, r, problems, not } = inspect(arg[0]), b = s.units?.force ?? "N";
    console.log(`${s.title ?? arg[0]}: ${r.equationCount} equations, ${r.unknowns.length} unknowns

ANSWERS`);
    for (const q of r.answers) console.log(`  ${q.name} = ${formatNumber(q.value, 4)} ${q.unit ?? ""}`);
    console.log(`
ALL UNKNOWNS (${b})`);
    for (const u of r.unknowns) console.log(`  ${u.key.padEnd(10)} ${symbolOf(u).padEnd(8)} ${formatNumber(u.value, 3)}`);
    if (!r.undetermined.length) {
      console.log("\nSOLUTION PATH");
      const T = [];
      for (const a of solutionPath(s, r).steps) {
        const found = determined(r, T);
        T.push(a.t);
        console.log(`  ${bodyName(s, a.k)}, ${equationName(s, a.eq, a.about)}:  ${equationText(a.t, found)}   ${a.solvedKeys.length ? a.solvedKeys.map((k) => symbolOf(r.unknowns.find((u) => u.key === k)) + " = " + formatNumber(r.scope[k])).join(", ") : "(solved together with the next equation)"}`);
      }
      const empty = r.equationCount - r.unknowns.length;
      if (empty > 0) console.log(`  Note: ${empty} extra equations: a part is free in a direction no load acts in (spinning about its own axis, or swaying on parallel links). That is fine if the figure is like that; otherwise a support is missing.`);
    }
    for (const d of s.diagrams ?? []) {
      const q = diagram(s, r, d), m = q.pts.reduce((a, p) => Math.abs(p.M) > Math.abs(a.M) ? p : a);
      console.log(`
DIAGRAM ${d.body}: largest |M| ${formatNumber(Math.abs(m.M), 3)}, x = ${formatNumber(m.x, 3)}`);
    }
    if (not.length) console.log("\nNOTES\n  " + not.join("\n  "));
    console.log(problems.length ? "\nPROBLEM\n  " + problems.join("\n  ") : "\nOK: equilibrium holds and the solution is unique. This does not prove that the figure was read correctly.");
    process.exitCode = problems.length ? 1 : 0;
  } else if (command === "prepare" && arg[1]) {
    const opts = { model: [], library: null, photo: null };
    for (let i = 2; i < arg.length; i += 2) {
      const k = arg[i].replace(/^--/, "");
      if (!(k in opts) || !arg[i + 1]) throw Error(`Unknown option: ${arg[i]}`);
      k === "model" ? opts.model.push(arg[i + 1]) : opts[k] = arg[i + 1];
    }
    prepare(arg[0], arg[1], opts);
  } else if (command === "compare" && arg[1]) {
    const [a, b] = arg.slice(0, 2).map((f) => {
      try {
        const q = inspect(f), k = q.problems.filter((x) => !q.r.warnings.includes(x));
        for (const u of q.r.warnings) console.log(`  warning (${f}): ${u}`);
        return k.length ? { error: k[0] } : Object.fromEntries(q.r.answers.map((c) => [c.name, c.value * unitScale(q.s, c)]));
      } catch (e) {
        return { error: e.message };
      }
    });
    let diff = false;
    if (a.error || b.error) {
      diff = true;
      console.log("  model 1:", a.error ?? "solved", "\n  model 2:", b.error ?? "solved");
    } else for (const k of /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k], z = b[k], m = Math.max(Math.abs(x ?? 0), Math.abs(z ?? 0)), same = x !== void 0 && z !== void 0 && Math.abs(Math.abs(x) - Math.abs(z)) <= 0.01 * m + 1e-9, isr = same && m > 1e-9 && Math.sign(x) !== Math.sign(z);
      if (!same) diff = true;
      console.log(`  ${k}: ${x === void 0 ? "none" : formatNumber(x, 3)} | ${z === void 0 ? "none" : formatNumber(z, 3)}  ${same ? isr ? "same size, opposite sign (check the direction convention)" : "same" : "DIFFERENT"}`);
    }
    console.log(diff ? "\nDIFFERENT: go back to the figure and find what the two models read differently." : "\nSAME: two independent readings agree.");
    process.exitCode = diff ? 1 : 0;
  } else if (command === "embed" && arg[2]) {
    const { s, problems } = inspect(arg[0]);
    if (problems.length) throw Error(problems.join("\n"));
    const t = readFileSync(arg[1], "utf8"), k = /(<script type="application\/json" id="embedded">)null(<\/script>)/;
    if (!k.test(t)) throw Error("The template has no place for a scene.");
    writeFileSync(arg[2], t.replace(k, (_, a, b) => a + JSON.stringify(s).replace(/</g, "\\u003c") + b));
    console.log("Written:", arg[2]);
  } else {
    console.log(HELP);
    process.exitCode = 2;
  }
} catch (e) {
  console.error("ERROR:", e instanceof SyntaxError ? "Could not read JSON: " + e.message : e.message);
  process.exitCode = 1;
}
