/**
 * Running core's own PostCSS plugin on a stylesheet: it expands `@nave` and writes Nave's `@layer`
 * order statement. The problems it finds are kept instead of thrown: a throw on Turbopack is cached
 * with no file dependencies, so the next build would fail with the stale report after the fix.
 */
import { isOrderWarning, navePlugin } from '@navecss/core/postcss'
import postcss from 'postcss'

import type { ExtendMap } from './extend.ts'
import type { NaveOptions } from './options.ts'

export interface DirectiveFinding {
  readonly text: string
  readonly line: number
  readonly column: number
}

export interface Expansion {
  /**
   * Whether the stylesheet holds a `@nave` directive.
   */
  readonly hasDirective: boolean
  /**
   * The problems in `@nave` directives: what `onUnknown` governs.
   */
  readonly findings: readonly DirectiveFinding[]
  /**
   * The order warnings: core raises them whatever `onUnknown` says, they never fail a build, and
   * the caller prints every one.
   */
  readonly orderWarnings: readonly DirectiveFinding[]
}

// As core's tokenizer reads CSS: only these five characters and CRLF end a hex escape, and only these
// characters past ASCII belong to a name (U+0000 reads as U+FFFD, so it is one of them).
const HEX_ESCAPE = String.raw`\\([\da-f]{1,6})(?:\r\n|[\t\n\f\r ])?`
const NON_ASCII = String.raw`\0\xb7\xc0-\xd6\xd8-\xf6\xf8-\u{37d}\u{37f}-\u{1fff}\u{200c}-\u{200d}\u{203f}-\u{2040}\u{2070}-\u{218f}\u{2c00}-\u{2fef}\u{3001}-\u{d7ff}\u{d800}-\u{dfff}\u{f900}-\u{fdcf}\u{fdf0}-\u{fffd}\u{10000}-\u{10ffff}`
const NAME = new RegExp(
  String.raw`^(?:${HEX_ESCAPE}|\\[^\n\f\r\da-f]|\\$|[\w\-${NON_ASCII}])+`,
  'iu',
)
const ESCAPE = new RegExp(String.raw`${HEX_ESCAPE}|\\(.)`, 'giu')

/**
 * The name of an at-rule in lower case, read as core reads it. PostCSS cuts a name at a backslash
 * and leaves the rest in the params (`@n\61ve flex` is named `n`), and keeps punctuation that ends a
 * name in CSS (`@nave.flex` is named `nave.flex`).
 */
function nameOf({ name, params, raws }: postcss.AtRule): string {
  const isCut = raws.afterName === '' && params.startsWith('\\')
  const [read = ''] = NAME.exec(isCut ? `${name}${params}` : name) ?? []
  return read
    .replaceAll(ESCAPE, (_escape, hex: string | undefined, character: string) =>
      hex === undefined ? character : characterOf(Number.parseInt(hex, 16)),
    )
    .toLowerCase()
}

/**
 * The character a number in an escape stands for: the replacement character when it is none.
 */
const characterOf = (code: number): string =>
  code === 0 || code > 0x10_ff_ff ? '\u{FFFD}' : String.fromCodePoint(code)

/**
 * Whether the root holds an at-rule of one of these names.
 */
function hasAtRule(root: postcss.Root, names: readonly string[]): boolean {
  let isFound = false
  root.walkAtRules((rule) => {
    isFound = names.includes(nameOf(rule))
    return isFound ? false : undefined
  })
  return isFound
}

/**
 * Every `@nave` at-rule of the root, matched as core matches the name.
 */
export function naveDirectivesIn(root: postcss.Root): postcss.AtRule[] {
  const found: postcss.AtRule[] = []
  root.walkAtRules((rule) => {
    if (nameOf(rule) === 'nave') found.push(rule)
  })
  return found
}

/**
 * Whether the root holds a `@nave` at-rule, matched as core matches the name.
 */
export const hasNaveDirective = (root: postcss.Root): boolean => hasAtRule(root, ['nave'])

/**
 * Whether core's plugin has anything to do in the root: a `@nave` to expand, or an `@layer` that may
 * need the order statement.
 */
export const isCorePluginNeeded = (root: postcss.Root): boolean =>
  hasAtRule(root, ['nave', 'layer'])

/**
 * Core's PostCSS plugin for one stylesheet, with the consumer's own atoms `extend`, already read.
 * Making it validates the map, so a stylesheet makes one and uses it for the expansion too. It also
 * writes the layer order statement, so a stylesheet that holds `@layer` and no `@nave` needs one.
 * Under `'ignore'` a problem is skipped; otherwise it is raised as a warning, which the expansion
 * returns, as is an order warning, which core raises whatever `onUnknown` says. Core prints a
 * warning instead under Turbopack unless told not to, and then this package would see none and
 * core would print its own line beside this package's report.
 */
export function corePluginFor(
  extend: ExtendMap | undefined,
  onUnknown: NaveOptions['onUnknown'],
): postcss.Plugin {
  return navePlugin({
    ...(extend !== undefined && { extend }),
    onUnknown: onUnknown === 'ignore' ? 'ignore' : 'warn',
    printWarnings: false,
  })
}

/**
 * What PostCSS has at run time and its types keep to its own classes.
 */
interface Markable {
  markDirty: () => void
}

/**
 * Marks the root and every node in it as not visited yet, as they are before any plugin's visitors
 * run. A run of its own over the root leaves them marked as visited, and the run that called this
 * plugin would then skip each of them for every other plugin in the list.
 */
function markUnvisited(root: postcss.Root): void {
  const mark = (node: postcss.Node): void => {
    ;(node as unknown as Markable).markDirty()
  }
  mark(root)
  root.walk(mark)
}

/**
 * Runs `plugin` alone over `root` and returns the warnings it raised.
 */
async function warningsOf(
  root: postcss.Root,
  plugin: postcss.Plugin,
  from: string | undefined,
): Promise<postcss.Warning[]> {
  try {
    const expanded = await postcss([plugin]).process(root, { from })
    return expanded.warnings()
  } finally {
    markUnvisited(root)
  }
}

/**
 * Runs `plugin`, made by `corePluginFor()`, on `root`: it writes the layer order statement and
 * expands the `@nave` directives. The other plugins in the list then visit the root as if this run
 * had not been, also when it fails. A problem is returned as a finding, for the caller to record
 * (`'error'`) or print (`'warn'`).
 */
export async function expandDirectives(
  root: postcss.Root,
  input: { readonly from: string | undefined; readonly plugin: postcss.Plugin | undefined },
): Promise<Expansion> {
  const hasDirective = hasNaveDirective(root)
  const { from, plugin } = input
  if (plugin === undefined) return { hasDirective, findings: [], orderWarnings: [] }
  const warnings = await warningsOf(root, plugin, from)
  const located = warnings.map((warning) => {
    const isOrder = isOrderWarning(warning)
    // A problem is framed at its directive; an order warning at the place core positions it, the
    // later atom's name or the later content.
    const start = isOrder ? undefined : warning.node.source?.start
    const finding = {
      text: warning.text,
      line: start?.line ?? warning.line,
      column: start?.column ?? warning.column,
    }
    return { finding, isOrder }
  })
  return {
    hasDirective,
    findings: located.filter((entry) => !entry.isOrder).map((entry) => entry.finding),
    orderWarnings: located.filter((entry) => entry.isOrder).map((entry) => entry.finding),
  }
}
