/**
 * The layer order a page's stylesheets register, read from the browser's own object model and not
 * by searching CSS text: a bundler can split one order statement into several rules with the same
 * order. A stylesheet names itself with a rule that sets `--sheet`. Not a test file and registers
 * no tests.
 */
import type { Page } from 'playwright'

import { SEVEN } from './layer-order-next-apps.ts'

/**
 * A layer rule of a stylesheet: a list of names, or a block with what it holds.
 */
type LayerRule =
  | { readonly name: string; readonly rules: readonly LayerRule[] }
  | { readonly names: readonly string[] }

export interface SheetReading {
  /**
   * The `--sheet` values the stylesheet sets, one per source file it holds.
   */
  readonly marks: readonly string[]
  readonly rules: readonly LayerRule[]
}

/**
 * A rule that names the stylesheet it is in.
 */
export const markOf = (name: string): string => `.mark-${name} {\n  --sheet: ${name};\n}\n`

/**
 * What the page function below reads of a CSS rule. This package's type check has no DOM library.
 */
interface PageRule {
  readonly cssRules?: Iterable<PageRule>
  readonly media?: { readonly mediaText: string }
  readonly name?: string
  readonly nameList?: Iterable<string>
  readonly style?: { readonly getPropertyValue: (property: string) => string }
}

interface PageGlobals {
  readonly document: { readonly styleSheets: Iterable<{ readonly cssRules: Iterable<PageRule> }> }
  readonly matchMedia: (query: string) => { readonly matches: boolean }
}

/**
 * Every stylesheet of the page, in document order. A rule under a media query that does not match
 * registers nothing, so it is left out. An `@import` a build left in is refused, since what it brings
 * in is not read.
 */
export function sheetsOf(page: Page): Promise<SheetReading[]> {
  return page.evaluate(() => {
    const { document, matchMedia } = globalThis as unknown as PageGlobals
    const layersIn = (rules: Iterable<PageRule>, marks: Set<string>): LayerRule[] =>
      [...rules].flatMap((rule): LayerRule[] => {
        const mark = rule.style?.getPropertyValue('--sheet').trim() ?? ''
        if (mark !== '') marks.add(mark)
        if (rule.nameList !== undefined) return [{ names: [...rule.nameList] }]
        if (rule.media !== undefined && !matchMedia(rule.media.mediaText).matches) return []
        const inner = layersIn(rule.cssRules ?? [], marks)
        return rule.constructor.name === 'CSSLayerBlockRule'
          ? [{ name: rule.name ?? '', rules: inner }]
          : inner
      })
    return [...document.styleSheets].map((sheet) => {
      if ([...sheet.cssRules].some((rule) => rule.constructor.name === 'CSSImportRule')) {
        throw new Error('a stylesheet of the page holds an @import, which is not read here')
      }
      const marks = new Set<string>()
      const rules = layersIn(sheet.cssRules, marks)
      return { marks: [...marks], rules }
    })
  })
}

type Tree = Map<string, Tree>

/**
 * The place of the layer `name` under `scope`, registering each of its parents that is new.
 */
function placeOf(scope: Tree, name: string): Tree {
  let place = scope
  for (const segment of name.split('.')) {
    const next = place.get(segment) ?? new Map<string, Tree>()
    place.set(segment, next)
    place = next
  }
  return place
}

/**
 * Registers the layers `rules` name under `scope`, in the order the browser does.
 */
function register(rules: readonly LayerRule[], scope: Tree): void {
  for (const rule of rules) {
    if ('names' in rule) for (const name of rule.names) placeOf(scope, name)
    // A layer with no name is one of its own, which no other rule can name.
    else
      register(rule.rules, rule.name === '' ? new Map<string, Tree>() : placeOf(scope, rule.name))
  }
}

/**
 * The names under `scope` as the browser orders them, a layer's sublayers ahead of its own rules.
 */
const namesUnder = (scope: Tree, prefix = ''): string[] =>
  [...scope].flatMap(([segment, inner]) => [
    ...namesUnder(inner, `${prefix}${segment}.`),
    `${prefix}${segment}`,
  ])

/**
 * Every layer the stylesheets register together, in the order the browser gives them.
 */
export function layersOf(sheets: readonly SheetReading[]): string[] {
  const scope: Tree = new Map()
  for (const sheet of sheets) register(sheet.rules, scope)
  return namesUnder(scope)
}

/**
 * Whether the stylesheets, in this order and with nothing before them, register all of Nave's
 * seven names in Nave's order.
 */
export const isInNaveOrder = (sheets: readonly SheetReading[]): boolean =>
  layersOf(sheets)
    .filter((name) => SEVEN.includes(name))
    .join(' ') === SEVEN.join(' ')

/**
 * The page's one stylesheet that holds the source file named `mark`.
 */
export function sheetOf(sheets: readonly SheetReading[], mark: string): SheetReading {
  const found = sheets.filter((sheet) => sheet.marks.includes(mark))
  if (found.length !== 1) {
    const marks = sheets.map((sheet) => sheet.marks.join('+')).join(', ')
    throw new Error(`${found.length} stylesheets hold "${mark}"; the page's hold: ${marks}`)
  }
  return found[0]!
}

/**
 * How many lists of the stylesheet open with the first of Nave's names.
 */
export const statementsIn = (sheet: SheetReading): number =>
  sheet.rules.filter((rule) => 'names' in rule && rule.names[0] === SEVEN[0]).length
