export const MAX_HELPERS = 6
export function safeModulePath(path: string) {
  return (
    path.length <= 350 &&
    /\.[cm]?[jt]s$/.test(path) &&
    !/\.d\.ts$/.test(path) &&
    path.split('/').every((s) => /^[\w$-][\w$.-]*$/.test(s))
  )
}
export function resolveImport(from: string, raw: string) {
  if (!/^\.\.?\//.test(raw)) return
  const parts = from.split('/').slice(0, -1)
  for (const piece of raw.split('/')) {
    if (piece === '..') {
      if (!parts.length) return
      parts.pop()
    } else if (piece !== '.') parts.push(piece)
  }
  const path = parts.join('/')
  return path !== from && safeModulePath(path) ? path : undefined
}
