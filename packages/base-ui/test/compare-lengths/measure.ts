/**
 * What each engine computes for the declarations and tokens of two builds.
 */
import type { Page } from 'playwright'

import { chromium, firefox, webkit } from 'playwright'

import type { Entry, Pair } from './sheets.ts'

const ENGINES = { chromium, firefox, webkit } as const
const WIDTHS = [320, 800] as const
const HEIGHT = 600

/**
The values Base UI writes inline on the elements that read them, so that no declaration is empty.
 */
const LIVE = {
  '--accordion-panel-height': '83px',
  '--active-tab-height': '29px',
  '--active-tab-left': '13px',
  '--active-tab-top': '17px',
  '--active-tab-width': '41px',
  '--anchor-width': '97px',
  '--available-height': '311px',
  '--collapsible-panel-height': '83px',
}

const pageOf = (tokens: string, properties: string): string => `<!doctype html>
<style>${tokens}</style>
<style>${properties}
  html { font-size: 16px }
  #parent { position: relative; width: 333px; height: 222px; border: 3px solid; font-size: 15px; ${Object.entries(
    LIVE,
  )
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ')} }
  #probe { border-style: solid; outline-style: solid; column-rule-style: solid }
</style>
<div id="parent"><div id="probe"></div></div>`

/**
 * Applies each declaration to a probe and reads back every longhand it set. Runs in the page. A
 * declaration the engine does not know sets nothing, and reads as `not supported`.
 */
const readAll = ([entries, names]: readonly [readonly Entry[], readonly string[]]): string[] => {
  const probe = document.querySelector<HTMLElement>('#probe')!
  const computed = getComputedStyle(probe)
  const declared = entries.map(({ important, privates, prop, value }) => {
    probe.removeAttribute('style')
    probe.style.setProperty(prop, value, important ? 'important' : '')
    const longhands = [...probe.style]
    for (const [name, own] of privates) {
      if (name !== prop) probe.style.setProperty(name, own)
    }
    return longhands.length === 0
      ? 'not supported'
      : longhands.map((name) => `${name}: ${computed.getPropertyValue(name)}`).join('; ')
  })
  const tokens = names.map((name) => {
    probe.removeAttribute('style')
    probe.style.setProperty('padding-left', `var(${name})`)
    probe.style.setProperty('box-shadow', `var(${name})`)
    probe.style.setProperty('letter-spacing', `var(${name})`)
    return `${computed.paddingLeft} / ${computed.boxShadow} / ${computed.letterSpacing}`
  })
  return [...declared, ...tokens]
}

export interface Side {
  /**
  The `@property` rules the build's sheets carry, tokens aside.
   */
  readonly properties: string
  readonly tokens: string
}

export interface Reading {
  readonly compared: number
  readonly differences: readonly string[]
  readonly unsupported: number
  readonly where: string
}

const readSide = async (
  page: Page,
  side: Side,
  entries: readonly Entry[],
  names: readonly string[],
): Promise<string[]> => {
  await page.setContent(pageOf(side.tokens, side.properties))
  return page.evaluate(readAll, [entries, names] as const)
}

const namesIn = (tokens: string): string[] => [
  ...new Set(tokens.matchAll(/^\s*(--nave-[\w-]+):/gm).map(([, name]) => name!)),
]

/**
 * Reads every pair and every token of the older build on both sides, in each engine and at each
 * window width.
 */
export const compare = async (
  before: Side,
  after: Side,
  pairs: readonly Pair[],
): Promise<Reading[]> => {
  const names = namesIn(before.tokens)
  const places = [...pairs.map(({ at }) => at), ...names]
  const readings: Reading[] = []
  for (const [engine, type] of Object.entries(ENGINES)) {
    const browser = await type.launch()
    try {
      for (const width of WIDTHS) {
        const page = await browser.newPage({ viewport: { height: HEIGHT, width } })
        const old = await readSide(
          page,
          before,
          pairs.map((pair) => pair.before),
          names,
        )
        const now = await readSide(
          page,
          after,
          pairs.map((pair) => pair.after),
          names,
        )
        await page.close()
        readings.push({
          compared: old.length,
          differences: old.flatMap((value, index) =>
            value === now[index] ? [] : [`${places[index]!}\n    ${value}\n    ${now[index]!}`],
          ),
          unsupported: old.filter(
            (value, index) => value === 'not supported' && now[index] === value,
          ).length,
          where: `${engine} at ${String(width)}px`,
        })
      }
    } finally {
      await browser.close()
    }
  }
  return readings
}
