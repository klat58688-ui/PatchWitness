import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import {
  DefaultIntrinsics,
  newQuickJSWASMModuleFromVariant,
  type QuickJSWASMModule,
} from 'quickjs-emscripten-core'
import type { Output, Pair, Reading, Value } from './types'
import { validate } from './values'

let modulePromise: Promise<QuickJSWASMModule> | undefined
export const loadEngine = () => (modulePromise ??= newQuickJSWASMModuleFromVariant(variant))

/*
 * This prelude runs only inside QuickJS. There is no host bridge, module loader, or
 * event pump. Check the return shape before serialization to keep undefined, NaN,
 * negative zero, holes, class instances and promises out of ordinary evidence.
 */
const prelude = String.raw`"use strict";
((fn) => {
  delete globalThis.eval;
  Object.defineProperty(Math, "random", { value: undefined, configurable: false, writable: false });
  const str = JSON.stringify, keys = Object.keys, isArray = Array.isArray;
  const proto = Object.getPrototypeOf, own = Object.hasOwn, finite = Number.isFinite;
  const descriptors = Object.getOwnPropertyDescriptors, allKeys=Reflect.ownKeys;
  const plain = Object.prototype, array = Array.prototype, objIs = Object.is;
  let budget=900;
  const valid = (v,depth=0) => {
    if (--budget<0 || depth>12) return false;
    if (v===null || typeof v==="boolean") return true;
    if (typeof v==="number") return finite(v) && !objIs(v,-0) && v<=9007199254740991 && v>=-9007199254740991;
    if (typeof v==="string") return v.length<=4096;
    if (typeof v!=="object" || "toJSON" in v) return false;
    if (isArray(v)) {
      if (proto(v)!==array || v.length>900 || keys(v).length!==v.length) return false;
      for (let i=0;i<v.length;i++) if (!own(v,i)) return false;
    } else if (proto(v)!==plain) return false;
    const ds=descriptors(v);
    for (const k of allKeys(ds)) {
      if (k==="length" && isArray(v)) continue;
      if (typeof k!=="string" || !ds[k].enumerable || !own(ds[k],"value") || !valid(ds[k].value,depth+1)) return false;
    }
    return true;
  };
`

export function runOne(q: QuickJSWASMModule, js: string, name: string, input: Value[]): Output {
  if (js.length > 12_000 || !/^[A-Za-z_$][\w$]{0,79}$/.test(name))
    return { ok: false, reason: 'unsupported' }
  try {
    validate(input)
  } catch {
    return { ok: false, reason: 'unsupported' }
  }
  const raw = JSON.stringify(input)
  if (raw.length > 8192) return { ok: false, reason: 'unsupported' }
  const rt = q.newRuntime()
  rt.setMemoryLimit(8 * 1024 * 1024)
  // Leave headroom for Wasm frames on browsers with smaller worker stacks.
  // Deep recursion should unwind inside the guest, before the host runs out.
  rt.setMaxStackSize(96 * 1024)
  let interrupts = 0,
    expired = false
  const until = performance.now() + 240
  rt.setInterruptHandler(() => (expired = ++interrupts > 850 || performance.now() > until))
  try {
    const ctx = rt.newContext({
      intrinsics: { ...DefaultIntrinsics, Date: false, Proxy: false, Promise: false },
    })
    try {
      // JS source always comes from extracted declarations, never a reply packet.
      // Arg values enter via JSON, never via interpolation as JavaScript expressions.
      // Define the guest outside the validator's lexical scope. A missing module
      // variable such as "args" or "budget" must never resolve to a runner local.
      const body =
        prelude +
        'const args = JSON.parse(' +
        JSON.stringify(raw) +
        ');\n' +
        'const result = fn(...args);\n' +
        'if (!valid(result)) return null;\nconst out=str(result);return out.length<=4096?out:null;\n' +
        '})((() => {\n' +
        js +
        '\nreturn ' +
        name +
        ';\n})())'
      const res = ctx.evalCode(body, 'work-sample.js', { type: 'global', strict: true })
      try {
        if (res.error) return { ok: false, reason: expired ? 'limit' : 'exception' }
        if (ctx.typeof(res.value) !== 'string') return { ok: false, reason: 'unsupported' }
        const value: unknown = JSON.parse(ctx.getString(res.value))
        validate(value)
        return { ok: true, value }
      } finally {
        res.dispose()
      }
    } finally {
      ctx.dispose()
    }
  } catch {
    return { ok: false, reason: expired ? 'limit' : 'unsupported' }
  } finally {
    rt.dispose()
  }
}

export function runPair(q: QuickJSWASMModule, pair: Pair, args: Value[]): Reading {
  // Trailing arguments may be omitted in JS, including parameters with defaults.
  if (!args.length || args.length > pair.params.length)
    return { before: { ok: false, reason: 'unsupported' }, after: { ok: false, reason: 'unsupported' } }
  const before = runOne(q, pair.beforeJS, pair.name, args)
  const after = runOne(q, pair.afterJS, pair.name, args)
  return { before, after }
}
