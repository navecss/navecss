/**
 * The options `withNave()` takes: the ones `navePlugin()` from `@navecss/core/vite` takes for the
 * atoms it ships, without `atomic` (this package has one behaviour), plus `extend` and
 * `onUnknown` of the `@nave` directive, and `uncheckedLayerOrder`, which the build check reads. A
 * value a type would refuse in TypeScript is refused here too, so a JavaScript config gets the
 * same answer.
 */
import type { AtomName } from '@navecss/core/atoms'
import type { AtomDefinition } from '@navecss/core/postcss'

import { assertOptions } from '@navecss/core/collect'

import { isReadableExtension } from './source-files.ts'

export interface NaveOptions {
  /**
   * Atoms always shipped, whether or not the build reads a use of them. `[]` adds none, and turns
   * off the warning `next build` prints when it read no use of an atom. `undefined` is the same as
   * leaving the option out.
   */
  keep?: readonly AtomName[]
  /**
   * By package name: the atoms a dependency's own `cx()` calls can produce.
   */
  keepFor?: Readonly<Record<string, readonly AtomName[]>>
  /**
   * Modules that re-export `cx` from `@navecss/core/cx` unchanged.
   */
  cxModules?: readonly string[]
  /**
   * Consumer-defined atoms for `@nave`, or the path of a module whose default export is them.
   */
  extend?: Readonly<Record<string, AtomDefinition>> | string
  /**
   * What a problem in a `@nave` directive does: `'error'` (default) fails `next build`, `'warn'`
   * prints it, `'ignore'` skips it. A directive Tailwind CSS removed ahead of this plugin is such a
   * problem. An order warning is not: it is printed whatever this option says, and never fails the
   * build.
   */
  onUnknown?: 'error' | 'ignore' | 'warn'
  /**
   * What `next build` does with an App Router route whose layer order it could not check, and
   * with `experimental.inlineCss`, under which it checks none: `'warn'` (the default) prints a
   * warning, or nothing for `experimental.inlineCss`, and the build goes on; `'error'` stops the
   * build. An inversion stops the build under both. The Pages Router is checked under neither.
   */
  uncheckedLayerOrder?: 'error' | 'warn'
}

const ON_UNKNOWN = new Set(['error', 'ignore', 'warn'])

/**
 * The names of the consumer's own atoms, when `extend` is an object; `undefined` while a module
 * path has not been read.
 */
function ownAtomsOf(extend: unknown): ReadonlySet<string> | undefined {
  if (typeof extend === 'string') return undefined
  if (typeof extend === 'object' && extend !== null) return new Set(Object.keys(extend))
  return new Set()
}

/**
 * Throws, naming `withNave()`, the first problem in `options`.
 */
export function assertNaveOptions(options: NaveOptions): void {
  const { onUnknown, extend } = options
  try {
    assertOptions(options, ownAtomsOf(extend))
  } catch (error) {
    throw new Error((error as Error).message.replace(/^navePlugin\(\): /, 'withNave(): '), {
      cause: error,
    })
  }
  if (onUnknown !== undefined && !ON_UNKNOWN.has(onUnknown)) {
    throw new Error("withNave(): onUnknown must be 'error', 'warn' or 'ignore'.")
  }
}

/**
 * Throws, naming `withNave()`, the first extension in the config's `pageExtensions` that the
 * package cannot read: a file the route selects and cannot parse is an error, never a skip.
 */
export function assertPageExtensions(pageExtensions: unknown): void {
  if (!Array.isArray(pageExtensions)) return
  for (const extension of pageExtensions) {
    if (typeof extension === 'string' && !isReadableExtension(extension)) {
      throw new Error(
        `withNave(): pageExtensions holds "${extension}", a kind of file this package cannot read, so it cannot tell which atoms the pages with that extension use. It reads JavaScript and TypeScript (js, jsx, mjs, cjs, ts, tsx, mts, cts) and Markdown (md, mdx), alone or after a prefix such as "page.".`,
      )
    }
  }
}
