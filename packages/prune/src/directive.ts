/**
 * Running core's own PostCSS plugin on a stylesheet: it expands `@nave` and writes Nave's `@layer`
 * order statement. The problems it finds are kept instead of thrown: a throw on Turbopack is cached
 * with no file dependencies, so the next build would fail with the stale report after the fix.
 */
import { isOrderWarning, navePlugin } from '@navecss/core/postcss'
import postcss from 'postcss'

import type { ExtendMap } from './extend.ts'
import type { NaveOptions } from './options.ts'

interface DirectiveFinding {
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

/**
 * Whether the root holds a `@nave` at-rule, matched as core matches the name.
 */
export function hasNaveDirective(root: postcss.Root): boolean {
  let isFound = false
  root.walkAtRules(/^nave$/i, () => {
    isFound = true
    return false
  })
  return isFound
}

/**
 * Whether core's plugin may have anything to do in the root: a `@nave` to expand, or an `@layer`
 * that may need the order statement. PostCSS cuts a name at a backslash and leaves the rest in the
 * params, so an at-rule cut there may be either, and core's plugin reads which.
 */
export function isCorePluginNeeded(root: postcss.Root): boolean {
  let isNeeded = false
  root.walkAtRules(({ name, params, raws }) => {
    isNeeded = /^(?:nave|layer)$/i.test(name) || (raws.afterName === '' && params.startsWith('\\'))
    return isNeeded ? false : undefined
  })
  return isNeeded
}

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
 * Runs `plugin`, made by `corePluginFor()`, on `root`: it writes the layer order statement and
 * expands the `@nave` directives. A problem is returned as a finding, for the caller to record
 * (`'error'`) or print (`'warn'`).
 */
export async function expandDirectives(
  root: postcss.Root,
  input: { readonly from: string | undefined; readonly plugin: postcss.Plugin | undefined },
): Promise<Expansion> {
  const hasDirective = hasNaveDirective(root)
  const { from, plugin } = input
  if (plugin === undefined) return { hasDirective, findings: [], orderWarnings: [] }
  const expanded = await postcss([plugin]).process(root, { from })
  const located = expanded.warnings().map((warning) => {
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
