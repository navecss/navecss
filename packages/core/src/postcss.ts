/**
 * Nave PostCSS plugin: resolves @nave directives, and writes Nave's `@layer` order statement into
 * a stylesheet that registers one of Nave's layers.
 *
 * A thin adapter over the host-free directive core (`src/directive/`):
 * `plan()` decides what a directive expands to and where it goes, this
 * file only wires the PostCSS plugin lifecycle to `handleAtRule()`
 * (`postcss-at-rule.ts`), which walks the AST to answer `plan()`'s three
 * facts and splices its result back in as PostCSS nodes. The order statement
 * is `postcss-layer-order.ts`'s, and goes in first, before `extend` loads and
 * before any directive expands. Where Tailwind CSS 4's plugin is listed after this one, a directive
 * it would remove is expanded in `Once`, ahead of it. One it did remove, in either order, is
 * reported. Setup, options and observable behaviour are unchanged except where this package's
 * CHANGELOG says so.
 *
 * Setup:
 *   import { navePlugin } from '@navecss/core/postcss'
 *   navePlugin()                         // Nave atoms only, fails build on unknown atom
 *   navePlugin({ extend: myAtoms })      // Nave + consumer atoms
 *   navePlugin({ onUnknown: 'warn' })    // Log and skip instead of failing the build
 *   navePlugin({ onUnknown: 'warn', printWarnings: false }) // Raise warnings only, never print
 *
 * `extend` is trusted, consumer-authored code (your build config, or the module a path names),
 * which can already run arbitrary JavaScript at build time: it is not sanitised input. Every
 * declaration, pseudo selector key, and media/container condition an atom carries is still
 * parsed, and one that does not parse as exactly that one construct is refused, since a typo
 * there is otherwise silent CSS injection into the generated output rather than a build error
 * at the point of the mistake.
 *
 * Consumer atoms:
 *   import type { AtomDefinition } from '@navecss/core/postcss'
 *   import { media } from '@navecss/tokens/breakpoints'
 *
 *   const myAtoms: Record<string, AtomDefinition> = {
 *     primaryButton: {
 *       declarations: {
 *         background:      'var(--nave-color-action-primary)',
 *         color:           'var(--nave-color-on-action-primary)',
 *         padding:         'var(--nave-spacing-control-md) var(--nave-spacing-control-lg)',
 *         'border-radius': 'var(--nave-radius-control)',
 *       },
 *       pseudos: {
 *         ':hover': { background: 'var(--nave-color-action-primary-hover)' },
 *       },
 *       media: {
 *         [media.phoneOnly]: {
 *           declarations: { width: '100%' },
 *         },
 *       },
 *     },
 *   }
 */
import type { Node, Parser, Plugin, AtRule as PostCSSAtRule, Result, Root } from 'postcss'

import type { AtomDefinition } from './atoms.ts'
import type { ExtendMap } from './directive/resolve.ts'
import type { LeftDirective } from './postcss-early.ts'
import type { RuleContext } from './postcss-rule.ts'

import { expandEarly, reportListedLast, reportRemoved } from './postcss-early.ts'
import { applyExtendModule, resolveExtendSpecifier } from './postcss-extend-module.ts'
import { createFold, foldError } from './postcss-fold.ts'
import { writeLayerOrder } from './postcss-layer-order.ts'
import { unproxied } from './postcss-node-utils.ts'
import { expandLeftovers, handleDirective } from './postcss-rule.ts'
import { droppedAhead, isCompiledByTailwind, neighboursOf } from './postcss-tailwind.ts'
import { snapshotExtendMap } from './snapshot-extend-atoms.ts'
import { validateExtendAtoms } from './validate-extend-atoms.ts'

export interface NavePluginOptions {
  /**
   * Consumer-defined atoms merged with Nave built-in atoms.
   * Consumer atoms win on name collision — your system owns its vocabulary.
   * These atoms resolve via @nave only. No global class. Not available in cx().
   *
   * A string is a path to a module instead, resolved against `process.cwd()`
   * at construction (a path that names no file throws right there, naming
   * the path and the directory; a package name is not looked up), then
   * loaded for its default export on every run and re-read whenever the
   * file's own bytes change (the modules it imports are not). Pass a
   * path when your host's build cache needs to see it as a dependency: an
   * inline object is invisible to a cached host's own cache key. A path
   * makes the plugin async: use `process(css).then(cb)`, not the sync `.css`
   * getter.
   */
  extend?: Record<string, AtomDefinition> | string

  /**
   * Behaviour on a problem in a @nave directive: an unknown atom name, no
   * atom named at all, anything but a name between the names (a comma, a
   * string), a {} block, a place the directive cannot expand, or a directive
   * Tailwind CSS removed before it could expand. Under
   * 'error', every such problem in one stylesheet is reported in one error.
   * 'warn'  — log and skip
   * 'error' — throw, failing the build (default)
   * 'ignore' — silently skip
   */
  onUnknown?: 'warn' | 'error' | 'ignore'

  /**
   * Whether a warning may be printed: a problem under 'warn', or an order warning. Under
   * Turbopack (`TURBOPACK` set), which shows no PostCSS warning, the plugin prints each one with
   * `console.warn` instead of raising it (default `true`). `false` raises it as a PostCSS warning
   * only, whatever `TURBOPACK` says: for a tool that runs the plugin itself and reports the
   * warnings it raises, telling the two apart with `isOrderWarning()`.
   */
  printWarnings?: boolean
}

/**
 * What the directives left for `root` are kept under. A `Document` has one `Once` and one `Root`
 * visit for each root it holds, so each of those is told apart. Any other result has one root,
 * which a plugin may replace before the visit, so it has one key whatever root that is.
 */
const keyOf = (result: Result, root: Root): Node | undefined =>
  result.root.type === 'document' ? unproxied(root) : undefined

export const navePlugin = (options: NavePluginOptions = {}): Plugin => {
  const { onUnknown = 'error', printWarnings = true, extend: extendOption } = options
  // A string `extend` resolves to an absolute path at construction, so
  // an unresolvable specifier fails when the host's config loads rather than
  // on the first stylesheet.
  const extendFile =
    typeof extendOption === 'string' ? resolveExtendSpecifier(extendOption) : undefined
  const staticExtend: ExtendMap =
    typeof extendOption === 'object' ? snapshotExtendMap(extendOption) : {}
  // The object form is trusted, consumer-authored code that can splice raw
  // strings into generated CSS: validate it once, at construction, same as
  // before this option grew a second (module-specifier) shape. The
  // specifier form has nothing to validate yet at this point — it is
  // validated after every load, below, since a dev server can hand it a
  // different object on every rebuild.
  validateExtendAtoms(staticExtend)
  const loadCache = new Map<string, Promise<ExtendMap>>()

  const plugin: Plugin = {
    postcssPlugin: 'postcss-nave',

    // Per-run state lives here, not in the factory closure above: PostCSS
    // calls `prepare(result)` once per `Result`, so two stylesheets sharing
    // one `navePlugin()` instance never share a `fold` or a resolved
    // `extend`, however their async hooks interleave (otherwise one
    // stylesheet's problems, or its loaded `extend`, could leak into another's).
    prepare(result) {
      const fold = createFold()
      let extend: ExtendMap = staticExtend
      const left = new Map<Node | undefined, readonly LeftDirective[]>()
      const context = (): RuleContext => ({ onUnknown, printWarnings, result, extend, fold })
      const besideTailwind = (root: Root, parse: Parser): void => {
        const { hasVisitors, isTailwindAhead, isTailwindBehind } = neighboursOf(plugin, result)
        if (isTailwindAhead) reportListedLast(droppedAhead(root, result, parse), context())
        if (isTailwindBehind && isCompiledByTailwind(root)) {
          left.set(keyOf(result, root), expandEarly(root, context(), hasVisitors))
        }
      }

      return {
        Once(root, { AtRule, parse }) {
          writeLayerOrder(root, AtRule)
          if (extendFile === undefined) {
            besideTailwind(root, parse)
            return
          }
          // Pushed before the load, unconditionally, so a host's dependency
          // graph sees the module whether or not this stylesheet errors.
          result.messages.push({
            type: 'dependency',
            plugin: 'postcss-nave',
            file: extendFile,
            parent: result.opts.from,
          })
          return applyExtendModule(extendFile, loadCache, (value) => {
            // Snapshotted and validated after every load, not once at
            // construction: a specifier's default export can change on
            // every rebuild, and each one is trusted, consumer-authored
            // code the same way the object form is. Runs before `extend`
            // is assigned, so a bad edit fails this run rather than
            // splicing into generated CSS first, and only the snapshot —
            // never the loaded module's own object — is kept for lookups.
            const snapshot = snapshotExtendMap(value)
            validateExtendAtoms(snapshot)
            extend = snapshot
            besideTailwind(root, parse)
          })
        },

        // Every `Once` has run by now. A stylesheet that changes later is visited again, and what
        // Tailwind removed from it is reported on the first visit only.
        Root(root) {
          const key = keyOf(result, root)
          reportRemoved(root, left.get(key) ?? [], context())
          left.delete(key)
        },

        AtRule(atRule: PostCSSAtRule) {
          handleDirective(atRule, context())
        },

        OnceExit(root) {
          expandLeftovers(root, context())
          const error = foldError(fold)
          if (error !== undefined) throw error
        },
      }
    },
  }
  return plugin
}

navePlugin.postcss = true

/**
 * A host-loaded entry point also carries a default export, since
 * hosts and every peer library load it that way (`import nave from
 * '@navecss/core/postcss'`). `navePlugin` stays the documented, named form.
 * @public
 */
export default navePlugin

export { type AtomDefinition } from './atoms.ts'

export { isOrderWarning } from './postcss-warn.ts'
