// Safe expression evaluator: computes text such as "L*cos(a)" without eval. Angles are in degrees.
const D = Math.PI / 180
const FN = {
  sin: x => Math.sin(x * D), cos: x => Math.cos(x * D), tan: x => Math.tan(x * D),
  asin: x => Math.asin(x) / D, acos: x => Math.acos(x) / D, atan: x => Math.atan(x) / D,
  atan2: (y, x) => Math.atan2(y, x) / D, sqrt: Math.sqrt, abs: Math.abs, min: Math.min, max: Math.max,
}
const TOKEN = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?)|(\*\*|[-+*/^(),]))/uy
const cache = new Map()

function compile(text) {
  const t = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.length) {
    if (!text.slice(TOKEN.lastIndex).trim()) break
    const at = TOKEN.lastIndex, m = TOKEN.exec(text)
    if (!m) throw Error(`"${text}": character ${at + 1} was not understood.`)
    t.push(m[1] ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] === '**' ? '^' : m[3] })
  }
  let i = 0
  const refs = new Set()
  const op = o => t[i]?.op === o && (i++, true)
  const need = o => { if (!op(o)) throw Error(`"${text}": expected "${o}".`) }
  function sum() {
    let a = product()
    for (;;) {
      if (op('+')) { const l = a, r = product(); a = s => l(s) + r(s) }
      else if (op('-')) { const l = a, r = product(); a = s => l(s) - r(s) }
      else return a
    }
  }
  function product() {
    let a = unary()
    for (;;) {
      if (op('*')) { const l = a, r = unary(); a = s => l(s) * r(s) }
      else if (op('/')) { const l = a, r = unary(); a = s => l(s) / r(s) }
      else return a
    }
  }
  function unary() {
    if (op('-')) { const a = unary(); return s => -a(s) }
    if (op('+')) return unary()
    const a = atom()
    if (op('^')) { const b = unary(); return s => a(s) ** b(s) }
    return a
  }
  function atom() {
    const k = t[i++]
    if (!k) throw Error(`"${text}" is incomplete.`)
    if ('n' in k) return () => k.n
    if (k.op === '(') { const a = sum(); need(')'); return a }
    if (k.id) {
      if (t[i]?.op === '(') {
        const f = Object.hasOwn(FN, k.id) && FN[k.id]
        if (!f) throw Error(`"${k.id}" is not a known function.`)
        i++
        const args = [sum()]
        while (op(',')) args.push(sum())
        need(')')
        return s => f(...args.map(a => a(s)))
      }
      if (k.id === 'pi') return () => Math.PI
      refs.add(k.id)
      return s => {
        if (!Object.hasOwn(s, k.id)) throw Error(`"${k.id}" is not defined ("${text}").`)
        return s[k.id]
      }
    }
    throw Error(`"${text}": expected "${k.op}" was not expected.`)
  }
  const run = sum()
  if (i < t.length) throw Error(`"${text}" has something extra at the end.`)
  return { run, refs: [...refs] }
}

function get(text) {
  if (!cache.has(text)) cache.set(text, compile(text))
  return cache.get(text)
}

export function evaluate(x, scope = {}) {
  const v = typeof x === 'number' ? x : typeof x === 'string' ? get(x).run(scope) : NaN
  if (!Number.isFinite(v)) throw Error(`"${x}" could not be turned into a number.`)
  return v
}
export const variables = x => typeof x === 'string' ? get(x).refs : []
