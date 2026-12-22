import type { GuestRequest, Reading, Pair, Value, Probe, BlindTask, Modules } from './types'
declare const EMBEDDED_WORKER: string
const running = new Map<Worker, () => void>()

function ask<T>(data: GuestRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([EMBEDDED_WORKER], { type: 'text/javascript' }))
    let worker: Worker
    try {
      worker = new Worker(url)
    } catch {
      URL.revokeObjectURL(url)
      reject(Error('This browser cannot run the local worker.'))
      return
    }
    const stop = () => {
      clearTimeout(timer)
      running.delete(worker)
      worker.terminate()
      URL.revokeObjectURL(url)
    }
    const fail = () => {
      stop()
      reject(Error('Replay unavailable. Continue with a conversation or try a smaller function.'))
    }
    const timer = setTimeout(fail, 4500)
    running.set(worker, fail)
    worker.onmessage = ({ data }) => {
      stop()
      if (data.ok) resolve(data.value)
      else reject(Error(data.message))
    }
    worker.onerror = fail
    worker.onmessageerror = fail
    worker.postMessage(data)
  })
}
export function cancelJobs() {
  for (const fail of [...running.values()]) fail()
}
export const inspect = (before: string, after: string, path = 'example.ts', modules?: Modules) =>
  ask<Pair[]>({ op: 'parse', before, after, path, modules })
export const replay = (pair: Pair, inputs: Value[][]) => ask<Reading[]>({ op: 'run', pair, inputs })
export const findProbes = (pair: Pair, seeds: [Value[], Value[]], pool: Value[][]) =>
  ask<Probe[]>({ op: 'probe', pair, seeds, pool })
export const runSuiteChunk = (tasks: BlindTask[]) => ask<(Reading | null)[][]>({ op: 'suite', tasks })
