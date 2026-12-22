import { parse } from '@babel/parser'
import type {
  Node,
  FunctionDeclaration,
  FunctionExpression,
  ArrowFunctionExpression,
} from '@babel/types'
import type { Pair, Modules } from './types'
import { resolveImport } from './paths'

export const FILE_CAP = 200_000
const FN_CAP = 12_000
type Fn = FunctionDeclaration | FunctionExpression | ArrowFunctionExpression
type Piece = {
  name: string
  params: string[]
  code: string
  js: string
  line: number
  refs: Set<string>
  constant?: boolean
}
type Unit = {
  items: Map<string, Piece>
  imports: Map<string, { path: string; exported: string }>
  exposed: Set<string>
}

function each(node: Node, visit: (node: Node, parent?: Node) => boolean | void, parent?: Node) {
  if (visit(node, parent) === false) return
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key.endsWith('Comments') || key === 'extra') continue
    for (const v of Array.isArray(value) ? value : [value]) {
      if (v && typeof v === 'object' && typeof v.type === 'string') each(v as Node, visit, node)
    }
  }
}

/** Strip only type syntax with no runtime semantics. Reparse the exact result as JS. */
function read(source: string, fn: Fn, name: string, declaration: boolean): Piece {
  if (!/^[A-Za-z_$][\w$]{0,79}$/.test(name) || fn.async || fn.generator || fn.params.length > 8)
    throw Error('Choose a smaller synchronous function.')
  const start = fn.start!,
    end = fn.end!
  if (end - start > FN_CAP) throw Error('Function exceeds the work sample limit.')
  const spans: [number, number][] = []
  const refs = new Set<string>()
  each(fn, (n, parent) => {
    if (
      [
        'TSTypeAnnotation',
        'TSTypeParameterDeclaration',
        'TSTypeParameterInstantiation',
        'TSInterfaceDeclaration',
        'TSTypeAliasDeclaration',
      ].includes(n.type)
    ) {
      spans.push([n.start!, n.end!])
      return false
    }
    if (
      n.type === 'TSAsExpression' ||
      n.type === 'TSSatisfiesExpression' ||
      n.type === 'TSNonNullExpression'
    ) {
      spans.push([n.expression.end!, n.end!])
    }
    if (n.type === 'Identifier') {
      if (n.optional && n.typeAnnotation) {
        const q = source.lastIndexOf('?', n.typeAnnotation.start!)
        if (q >= n.start!) spans.push([q, q + 1])
      }
      if (!(parent?.type === 'MemberExpression' && parent.property === n && !parent.computed)) {
        refs.add(n.name)
        if (
          /^(Date|performance|crypto|Promise|globalThis|eval|Function|WebAssembly|window|document|XMLHttpRequest|fetch|require|process|console|setTimeout|setInterval|navigator|localStorage|sessionStorage|Intl|Atomics|SharedArrayBuffer|WeakRef|Proxy)$/.test(
            n.name,
          )
        )
          throw Error('This function depends on external state.')
      }
    }
    if (
      [
        'Import',
        'ImportExpression',
        'MetaProperty',
        'ThisExpression',
        'Super',
        'AwaitExpression',
        'YieldExpression',
        'JSXElement',
        'JSXFragment',
        'WithStatement',
        'DebuggerStatement',
      ].includes(n.type)
    )
      throw Error('Use a standalone function.')
  })
  let js = source.slice(start, end)
  for (const [l, r] of spans.sort((a, b) => b[0] - a[0]))
    js = js.slice(0, l - start) + js.slice(r - start)
  const wrap = (s: string) => (declaration ? s : 'const ' + name + ' = ' + s + ';')
  js = wrap(js)
  const code = wrap(source.slice(start, end))
  const params = fn.params.map((p, i) => {
    const v = p.type === 'AssignmentPattern' ? p.left : p
    return v.type === 'Identifier' ? v.name : 'arg' + (i + 1)
  })
  const tree = parse(js, { sourceType: 'script', strictMode: true })
  if (tree.program.body.length !== 1) throw Error('Unsupported declaration.')
  return { name, params, js, code, line: fn.loc?.start.line || 1, refs }
}

// Constant initializers have a deliberately small grammar. Do not copy general
// module initializers, accessors, computed keys or top-level expressions.
function literalData(n: Node): boolean {
  if (
    ['NumericLiteral', 'StringLiteral', 'NullLiteral', 'BooleanLiteral', 'RegExpLiteral'].includes(
      n.type,
    )
  )
    return true
  if (n.type === 'UnaryExpression')
    return ['-', '+'].includes(n.operator) && n.argument.type === 'NumericLiteral'
  if (n.type === 'ArrayExpression') return n.elements.every((x) => !!x && literalData(x))
  if (n.type === 'ObjectExpression')
    return n.properties.every(
      (x) => x.type === 'ObjectProperty' && !x.computed && !x.shorthand && literalData(x.value),
    )
  return (
    n.type === 'NewExpression' &&
    n.callee.type === 'Identifier' &&
    ['Map', 'Set', 'RegExp'].includes(n.callee.name) &&
    n.arguments.length <= 2 &&
    n.arguments.every(literalData)
  )
}

function declarations(raw: string, path: string): Unit {
  if (raw.length > FILE_CAP)
    throw Error('Use a file under 200,000 characters or paste just the changed function.')
  const source = raw.replace(/\r\n?/g, '\n')
  // Keep parentheses as nodes so stripping a TS postfix cast cannot remove
  // the closing parenthesis of a grouped runtime expression.
  const tree = parse(source, {
    sourceType: 'unambiguous',
    createParenthesizedExpressions: true,
    plugins: /\.[jt]sx$/i.test(path) ? ['typescript', 'jsx'] : ['typescript'],
  })
  const results = new Map<string, Piece>()
  const imports: Unit['imports'] = new Map()
  const exposed = new Set<string>()
  const topLevelUse = new Set<string>()
  for (const item of tree.program.body) {
    const n =
      item.type === 'ExportNamedDeclaration' || item.type === 'ExportDefaultDeclaration'
        ? item.declaration
        : item
    const exported = item.type === 'ExportNamedDeclaration'
    if (n?.type === 'ImportDeclaration' && n.importKind !== 'type') {
      const file = resolveImport(path, n.source.value)
      if (file)
        for (const spec of n.specifiers)
          if (
            spec.type === 'ImportSpecifier' &&
            spec.importKind !== 'type' &&
            spec.imported.type === 'Identifier' &&
            /^[A-Za-z_$][\w$]*$/.test(spec.local.name) &&
            /^[A-Za-z_$][\w$]*$/.test(spec.imported.name)
          )
            imports.set(spec.local.name, { path: file, exported: spec.imported.name })
    }
    if (
      n &&
      n.type !== 'FunctionDeclaration' &&
      n.type !== 'VariableDeclaration' &&
      n.type !== 'ImportDeclaration' &&
      !n.type.startsWith('TS')
    )
      each(n, (x) => {
        if (x.type === 'Identifier') topLevelUse.add(x.name)
      })
    const record = (fn: Fn, name: string, decl = false) => {
      try {
        results.set(name, read(source, fn, name, decl))
        if (exported) exposed.add(name)
      } catch {
        /* Unsupported symbols cannot be a runnable target. */
      }
    }
    if (n?.type === 'FunctionDeclaration' && n.id) record(n, n.id.name, true)
    if (n?.type === 'VariableDeclaration') {
      for (const d of n.declarations) {
        let init = d.init
        while (init?.type === 'ParenthesizedExpression') init = init.expression
        if (
          d.id.type === 'Identifier' &&
          (init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression')
        )
          record(init, d.id.name)
        else if (
          n.kind === 'const' &&
          d.id.type === 'Identifier' &&
          init &&
          literalData(init) &&
          /^[A-Za-z_$][\w$]*$/.test(d.id.name)
        ) {
          const name = d.id.name
          let v = source.slice(init.start!, init.end!)
          const edits: [number, number][] = []
          each(init, (x) => {
            if (x.type === 'TSTypeParameterInstantiation') {
              edits.push([x.start!, x.end!])
              return false
            }
          })
          for (const [l, r] of edits.reverse())
            v = v.slice(0, l - init.start!) + v.slice(r - init.start!)
          const js = 'const ' + name + ' = ' + v + ';'
          results.set(name, {
            name,
            params: [],
            code: 'const ' + source.slice(d.start!, d.end!) + ';',
            js,
            line: d.loc?.start.line || 1,
            refs: new Set(),
            constant: true,
          })
          if (exported) exposed.add(name)
        } else if (init)
          each(init, (x) => {
            if (x.type === 'Identifier') topLevelUse.add(x.name)
          })
      }
    }
  }
  for (const k of topLevelUse) if (results.get(k)?.constant) results.delete(k)
  return { items: results, imports, exposed }
}

function dependencies(
  target: Piece,
  root: Unit,
  origin: string,
  modules: Modules,
  side: 'before' | 'after',
) {
  const needs = new Set<string>(),
    helpers = new Set<string>()
  const loaded = new Map<string, Unit>([[origin, root]])
  let remaining = 24
  let truncated = false
  function scope(unit: Unit, targets: Piece[], chain: string[]): { js: string; code: string } {
    const visited = new Set<Piece>()
    const imported = new Map<string, Map<string, string>>()
    function visit(p: Piece) {
      if (visited.has(p)) return
      if (--remaining < 0) throw Error('Too many dependencies.')
      visited.add(p)
      for (const ref of p.refs) {
        const local = unit.items.get(ref)
        if (local) {
          visit(local)
          continue
        }
        const imp = unit.imports.get(ref)
        if (!imp) continue
        // Unsupported edges are never offered for fetching. Keep the partial
        // graph for independent branches that do not need those bindings.
        if (chain.includes(imp.path) || chain.length > 2) {
          truncated = true
          continue
        }
        if (!Object.hasOwn(modules, imp.path)) {
          needs.add(imp.path)
          continue
        }
        if (!imported.has(imp.path)) imported.set(imp.path, new Map())
        imported.get(imp.path)!.set(ref, imp.exported)
      }
    }
    targets.forEach(visit)
    const list = [...visited].sort((a, b) => a.line - b.line)
    const code = list.map((p) => p.code)
    const js = list.map((p) => p.js)
    for (const [path, names] of imported) {
      if (!loaded.has(path)) loaded.set(path, declarations(modules[path][side], path))
      const other = loaded.get(path)!
      const keys = [...new Set(names.values())]
      const pieces = keys.map((n) => {
        const x = other.items.get(n)
        if (!x || !other.exposed.has(n)) throw Error('Unsupported helper export.')
        return x
      })
      const body = scope(other, pieces, [...chain, path])
      helpers.add(path)
      // Each imported module gets a lexical scope. Limit the visible change
      // to declarations and explicit aliases, and keep the main function first.
      const vars = [...names].map(([a, b]) => (a === b ? a : b + ': ' + a)).join(', ')
      const head = 'const { ' + vars + ' } = (() => {\n'
      const tail = '\nreturn { ' + keys.join(', ') + ' };\n})();'
      js.unshift(head + body.js + tail)
      code.push('// Local import · ' + path + '\n' + head + body.code + tail)
    }
    const output = { js: js.join('\n'), code: code.join('\n\n') }
    if (output.code.length > FN_CAP || output.js.length > FN_CAP)
      throw Error('Choose a smaller function.')
    return output
  }
  return { ...scope(root, [target], [origin]), needs, helpers, truncated }
}

export function extract(
  before: string,
  after: string,
  path = 'example.ts',
  modules: Modules = {},
): Pair[] {
  if (!before.trim() || !after.trim()) throw Error('Include both versions of the same named function.')
  let old: Unit, current: Unit
  try {
    old = declarations(before, path)
    current = declarations(after, path)
  } catch {
    throw Error(
      'Could not read both versions. Use small JavaScript or TypeScript functions with the same name.',
    )
  }
  const result: Pair[] = []
  for (const [name, b] of current.items) {
    const a = old.items.get(name)
    if (!a || a.constant || b.constant || a.params.length !== b.params.length || !b.params.length)
      continue
    try {
      const x = dependencies(a, old, path, modules, 'before'),
        y = dependencies(b, current, path, modules, 'after')
      if (x.js === y.js) continue
      const needs = [...new Set([...x.needs, ...y.needs])].sort()
      const helpers = [...new Set([...x.helpers, ...y.helpers])].sort()
      result.push({
        name,
        params: b.params,
        before: x.code,
        after: y.code,
        beforeJS: x.js,
        afterJS: y.js,
        start: b.line,
        ...(needs.length ? { needs } : {}),
        ...(helpers.length ? { helpers } : {}),
        ...(x.truncated || y.truncated ? { truncated: true } : {}),
      })
    } catch {
      /* Leave complex graphs to the discussion path. */
    }
    if (result.length === 40) break
  }
  if (!result.length)
    throw Error(
      'No changed, standalone function with the same name and inputs on both sides. Choose another file, paste a smaller example, or continue with a conversation.',
    )
  return result
}
