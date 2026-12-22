import type { Pair, Work, Value, Guess } from './types'
import round from '../round.json'

export type Sample = {
  id: string
  title: string
  filename: string
  summary: string
  name: string
  before: string
  after: string
  changed: Guess
  stable: Guess
  example: Value[]
  hint: string
  level: string
  token: string
}
export const samples: Sample[] = [
  {
    id: 'shipping',
    title: 'The $50 shipping bug',
    filename: 'checkout/shipping.ts',
    summary: 'Customers were promised free shipping on orders of $50 or more. The fee is in dollars.',
    name: 'shippingFee',
    level: 'Guided',
    token: '01',
    before:
      'function shippingFee(total: number) {\n  const threshold = 50;\n  return total > threshold ? 0 : 5;\n}',
    after:
      'function shippingFee(total: number) {\n  const threshold = 50;\n  return total >= threshold ? 0 : 5;\n}',
    changed: { args: [50], before: 5, after: 0 },
    stable: { args: [49], before: 5, after: 5 },
    example: [50],
    hint: 'An exact $50 order used to pay $5. For the second test, try one dollar less.',
  },
  {
    id: 'round',
    title: 'A missing cent',
    filename: 'src/math/round.ts',
    summary:
      'A real fix from es-toolkit #2248. Rounding 1.005 to two decimal places can lose a cent. Find a nearby value the patch leaves alone.',
    name: 'round',
    level: 'Open source',
    token: '02',
    before: round.before,
    after: round.after,
    changed: { args: [1.005, 2], before: 1, after: 1.01 },
    stable: { args: [1.004, 2], before: 1, after: 1 },
    example: [1.005, 2],
    hint: 'Try 1.005 with precision 2, then 1.004. Just below the half-cent boundary both results are 1.',
  },
  {
    id: 'availability',
    title: 'The last ticket',
    filename: 'events/availability.js',
    summary:
      'Two people can request the same seat. The counter should never display a negative number of available seats.',
    name: 'remaining',
    level: 'Two inputs',
    token: '03',
    before: 'function remaining(capacity, sold) {\n  const left = capacity - sold;\n  return left;\n}',
    after:
      'function remaining(capacity, sold) {\n  const left = capacity - sold;\n  return Math.max(0, left);\n}',
    changed: { args: [40, 41], before: -1, after: 0 },
    stable: { args: [40, 38], before: 2, after: 2 },
    example: [40, 41],
    hint: 'Try selling 41 tickets for 40 seats, then 38 tickets for the same room.',
  },
  {
    id: 'tags',
    title: 'Duplicate tags',
    filename: 'search/tags.ts',
    summary:
      'The search box should count each tag once, even if it is selected twice. Tag names are case sensitive.',
    name: 'tagCount',
    level: 'Arrays',
    token: '04',
    before: 'const tagCount = (tags: string[]) => {\n  return tags.length;\n};',
    after: 'const tagCount = (tags: string[]) => {\n  return new Set(tags).size;\n};',
    changed: { args: [['red', 'red', 'blue']], before: 3, after: 2 },
    stable: { args: [['red', 'blue']], before: 2, after: 2 },
    example: [['red', 'red', 'blue']],
    hint: 'Use an array of strings. Try ["red","red","blue"] and then ["red","blue"].',
  },
]

export function sampleWork(s: Sample, pairs: Pair[]): Work {
  const pair = pairs.find((p) => p.name === s.name)
  if (!pair) throw Error('Could not isolate the sample.')
  const { id, title, summary, filename, changed, stable, example, hint } = s
  return {
    source: { type: 'sample', id },
    title,
    summary,
    filename,
    pair,
    demo: { changed, stable, example, hint },
  }
}

export const localExample = {
  before: 'function pages(items, size) {\n  return Math.floor(items / size);\n}',
  after: 'function pages(items, size) {\n  return Math.ceil(items / size);\n}',
}
