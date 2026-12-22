import { isDeepStrictEqual } from 'node:util'
import { report as measure, type Observation } from '../src/core/metrics'

export type { Gold, Observation } from '../src/core/metrics'
// The Node audit uses an independent comparator and the browser uses bounded JSON equality.
export const report = (rows: Observation[]) => measure(rows, isDeepStrictEqual)
