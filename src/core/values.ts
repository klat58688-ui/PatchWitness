import type { Value, Reading, Finding, Guess, Purpose, Pair } from './types'

export const MAX_INPUT = 4096
const forbidden = new Set(['__proto__', 'constructor', 'prototype'])

/** Bound both the size and shape. No coercion of false, 0, empty string or null. */
export function validate(value: unknown, depth = 0, budget = { nodes: 0 }): asserts value is Value {
  if (depth > 12 || ++budget.nodes > 900) throw new Error('Use a smaller JSON value.')
  if (value === null || typeof value === 'boolean') return
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER || Object.is(value, -0))
      throw new Error('Use finite numbers within the safe integer range. Negative zero is unsupported.')
    return
  }
  if (typeof value === 'string' && value.length <= MAX_INPUT) return
  if (Array.isArray(value)) {
    for (const v of value) validate(v, depth + 1, budget)
    return
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [k, v] of Object.entries(value)) {
      if (forbidden.has(k) || k.length > 512) throw new Error('Unsupported object key.')
      validate(v, depth + 1, budget)
    }
    return
  }
  throw new Error('Use a short JSON number, string, boolean, array, object or null.')
}

export function parseValue(raw: string): Value {
  if (raw.length > MAX_INPUT) throw new Error('Keep each value under 4,096 characters.')
  if (!raw.trim()) throw new Error('Complete each prediction before running the test.')
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    throw new Error('Enter JSON. Put text in double quotes, for example "EU".')
  }
  validate(v)
  return v
}

export function equal(a: Value, b: Value): boolean {
  if (a === b) return true
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]))
    )
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
  )
}

export function json(v: Value): string {
  return JSON.stringify(v)
}
export function describeArgs(pair: Pair, args: Value[]) {
  return pair.name + '(' + args.map(json).join(', ') + ')'
}

export function check(guess: Guess, reading: Reading, purpose: Purpose): Finding {
  const { before, after } = reading
  const make = (status: Finding['status'], detail: string): Finding => ({
    guess,
    reading,
    purpose,
    status,
    detail,
  })
  if (!before.ok || !after.ok)
    return make(
      'inconclusive',
      'The isolated runner could not compare both outputs. Try another input or discuss it together.',
    )
  const same = equal(before.value, after.value)
  if (purpose === 'changed' && same)
    return make(
      'revisit',
      'Both versions returned the same value. Try the case this fix was meant to change.',
    )
  if (purpose === 'stable' && !same)
    return make('revisit', 'This input changes the output. Try a case that should stay the same.')
  const a = equal(before.value, guess.before),
    b = equal(after.value, guess.after)
  if (!a || !b)
    return make(
      'revisit',
      (!a && !b
        ? 'Both predictions differ'
        : !a
          ? 'The before prediction differs'
          : 'The after prediction differs') + ' from the replay. Check types and assumptions together.',
    )
  return make(
    'reproduced',
    purpose === 'followup'
      ? 'Both predictions match the new input.'
      : same
        ? 'Both versions preserve the expected behavior.'
        : 'This input exposes the change. Both predictions match.',
  )
}

/** Nearby probes are proposed only after a candidate chooses an input. */
export function neighbors(args: Value[]): Value[][] {
  const out: Value[][] = []
  const add = (i: number, v: Value) => {
    const next = args.slice()
    next[i] = v
    try {
      validate(next)
    } catch {
      return
    }
    if (json(next).length > MAX_INPUT || equal(next, args) || out.some((x) => equal(x, next))) return
    out.push(next)
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (typeof a === 'number') {
      for (const d of [1, -1, 2, -2, 5, -5, 10, -10]) add(i, Number((a + d).toPrecision(14)))
    } else if (typeof a === 'boolean') add(i, !a)
    else if (typeof a === 'string') {
      for (const s of [a.toUpperCase(), a.toLowerCase(), a.trim(), a + ' ', a + 'x', a.slice(1), ''])
        add(i, s)
    } else if (Array.isArray(a)) {
      for (const arr of [a.slice(1), [...a].reverse(), a.concat(a.slice(0, 1)), []]) add(i, arr)
    } else if (a !== null) {
      for (const key of Object.keys(a).slice(0, 5)) {
        const obj = { ...a }
        if (typeof obj[key] === 'number') {
          add(i, { ...obj, [key]: Number(obj[key]) + 1 })
          add(i, { ...obj, [key]: Number(obj[key]) - 1 })
        }
        if (typeof obj[key] === 'boolean') add(i, { ...obj, [key]: !obj[key] })
        delete obj[key]
        add(i, obj)
      }
    }
  }
  return out.slice(0, 36)
}

export function probePool(a: Value[], b: Value[], rand = Math.random) {
  const pool = [...neighbors(a), ...neighbors(b)].filter(
    (v, i, all) => !equal(v, a) && !equal(v, b) && all.findIndex((t) => equal(t, v)) === i,
  )
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  // Keep the nearest boundary examples for each seed alongside a random draw.
  const anchors = [a, b].flatMap((seed) =>
    neighbors(seed)
      .filter((x) => !equal(x, a) && !equal(x, b))
      .slice(0, 2),
  )
  return [...anchors, ...pool].filter((v, i, all) => all.findIndex((t) => equal(t, v)) === i).slice(0, 8)
}
