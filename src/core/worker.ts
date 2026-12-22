import { extract } from './extract'
import { loadEngine, runPair } from './replay'
import { planProbes } from './alternatives'
import type { GuestRequest } from './types'

self.onmessage = async ({ data }: MessageEvent<GuestRequest>) => {
  try {
    if (data.op === 'parse') {
      const pairs = extract(data.before, data.after, data.path, data.modules)
      self.postMessage({ ok: true, value: pairs })
      return
    }
    if (data.op === 'probe' && data.pool.length <= 8 && data.seeds.length === 2) {
      const value = planProbes(await loadEngine(), data.pair, data.seeds, data.pool)
      self.postMessage({ ok: true, value })
      return
    }
    if (data.op === 'suite' && data.tasks.length <= 6) {
      const q = await loadEngine()
      const value = data.tasks.map((task) => {
        if (task.inputs.length > 100) throw Error('Excessive batch.')
        try {
          const p = extract(task.before, task.after).find((f) => f.name === task.fn)
          return task.inputs.map((args) => (p ? runPair(q, p, args) : null))
        } catch {
          return task.inputs.map(() => null)
        }
      })
      self.postMessage({ ok: true, value })
      return
    }
    if (data.op !== 'run' || data.inputs.length > 12) throw Error('Invalid batch.')
    const q = await loadEngine()
    const reading = data.inputs.map((input) => runPair(q, data.pair, input))
    self.postMessage({ ok: true, value: reading })
  } catch (e) {
    self.postMessage({
      ok: false,
      message:
        data.op === 'parse' && e instanceof Error ? e.message : 'Replay is unavailable on this device.',
    })
  }
}
