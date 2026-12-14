/**
 * Pages generated from a seed for the brute-force reading of `layer-order-worlds-oracle.ts`: each
 * a few stylesheets of `@layer` statements under link `media` values, `@media` queries and
 * possibly absent links, with at most six distinct conditions. Not a test file.
 */
import type { Case, CaseEntry, Statement } from './layer-order-worlds-oracle.ts'

import { NAVE_NAMES } from './layer-order-mutants.ts'
import { eventsOf } from './layer-order-worlds-oracle.ts'

/**
 * A seeded generator of numbers in [0, 1).
 */
function generator(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

const NAMES = [...NAVE_NAMES, 'tokens', 'components', 'vendor']
const LINK_MEDIA = [undefined, undefined, 'print', 'screen']
const QUERIES = ['print', 'screen', '(min-width: 1px)']

/**
 * One generated stylesheet.
 */
function sheetOf(random: () => number, index: number): CaseEntry {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
  if (random() < 0.12) return { kind: 'unread', stylesheet: `https://cdn.test/${index}.css` }
  const statements = Array.from({ length: 1 + Math.floor(random() * 3) }, (): Statement => {
    const names = random() < 0.3 ? [...NAVE_NAMES] : [pick(NAMES)]
    const media = random() < 0.35 ? [pick(QUERIES)] : []
    return { names, media }
  })
  return {
    kind: 'sheet',
    stylesheet: `/s${index}.css`,
    media: pick(LINK_MEDIA),
    isAbsent: random() < 0.15,
    statements,
  }
}

/**
 * `count` cases from `seed`, each with at most six distinct conditions.
 */
export function generatedCases(seed: number, count: number): Case[] {
  const random = generator(seed)
  const cases: Case[] = []
  while (cases.length < count) {
    const page = Array.from({ length: 1 + Math.floor(random() * 4) }, (_, index) =>
      sheetOf(random, index),
    )
    const keys = new Set(
      eventsOf(page).flatMap((event) => (event.kind === 'layer' ? event.keys : [])),
    )
    if (keys.size <= 6) cases.push(page)
  }
  return cases
}
