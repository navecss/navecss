/**
 * The `@nave` directives Tailwind CSS 4's PostCSS plugin removed because it is listed ahead of this
 * one. Core's plugin makes the same check with its own code: sharing it would take a public name in
 * core, and core's plugin does not run in the list the PostCSS config gives here.
 */
import type { AtRule, Parser, Plugin, Result, Root, Syntax } from 'postcss'

import postcss from 'postcss'

import { postcssConfigFilesFor } from './config-files.ts'
import { type DirectiveFinding, naveDirectivesIn } from './directive.ts'
import { dependencyMessages } from './messages.ts'
import { REMOVED_BY_TAILWIND } from './texts.ts'

const NAVE_PLUGINS: ReadonlySet<unknown> = new Set(['postcss-nave', 'postcss-nave-prune'])

/**
 * Whether Tailwind's plugin is listed ahead of every Nave plugin. The one that asks is in the list,
 * so there is always one to be ahead of.
 */
function isTailwindFirst(result: Result): boolean {
  const names = result.processor.plugins.map((plugin) => (plugin as Partial<Plugin>).postcssPlugin)
  const first = names.indexOf('tailwindcss')
  return first !== -1 && first < names.findIndex((name) => NAVE_PLUGINS.has(name))
}

/**
 * Whether Tailwind removes the directive: it has no block, or a block with nothing but comments.
 */
const isBare = (directive: AtRule): boolean =>
  (directive.nodes ?? []).every((node) => node.type === 'comment')

/**
 * The text PostCSS was handed, read again with the parser it was read with.
 */
function readAgain(text: string, { opts }: Result): Root {
  const given = opts.parser ?? opts.syntax
  const parse = (given as Syntax | undefined)?.parse ?? (given as Parser | undefined)
  return (parse ?? postcss.parse)(text, opts) as Root
}

/**
 * Each directive Tailwind removed ahead of this plugin, as a problem at its place. None when a
 * directive Tailwind would have removed is still in the stylesheet, or its text cannot be read.
 */
export function removedByTailwind(root: Root, result: Result): DirectiveFinding[] {
  const text = root.source?.input.css
  if (text === undefined || !isTailwindFirst(result)) return []
  if (naveDirectivesIn(root).some((directive) => isBare(directive))) return []
  try {
    return naveDirectivesIn(readAgain(text, result))
      .filter((directive) => isBare(directive))
      .map(({ source }) => ({
        text: REMOVED_BY_TAILWIND,
        line: source?.start?.line ?? 1,
        column: source?.start?.column ?? 1,
      }))
  } catch {
    return []
  }
}

/**
 * Declares the PostCSS config of the project in `dir`, so the bundler runs the stylesheet again once
 * the order of the plugins in it is corrected. No path outside `root` is declared.
 */
export function declareConfig(result: Result, dir: string, root: string): void {
  result.messages.push(
    ...dependencyMessages({
      root,
      parent: result.opts.from,
      files: postcssConfigFilesFor(dir),
      directories: [],
    }),
  )
}
