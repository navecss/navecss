/**
 * Tailwind CSS 4's PostCSS plugin beside Nave's: the real plugin, the stand-ins for other plugins,
 * and the stylesheets the two packages' tests share. Everything runs in one process, so every run
 * takes a `from` of its own that is not on disk: Tailwind reuses an earlier compile of a path only
 * when the file exists.
 */
import type { AcceptedPlugin, AtRule, Document, Plugin, ProcessOptions, Result } from 'postcss'

import tailwindcss from '@tailwindcss/postcss'
import { randomUUID } from 'node:crypto'
import { mkdirSync, symlinkSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import postcss from 'postcss'

/**
 * Where the stylesheets are said to be: a directory that resolves `tailwindcss` and holds the
 * modules `@config` and `@plugin` name.
 */
export const SHEET_DIR = path.resolve(import.meta.dirname, '../fixtures/beside-tailwind')

/**
 * The import every stylesheet that Tailwind must compile opens with.
 */
export const TRIGGER = "@import 'tailwindcss/theme';\n"

/**
 * Where Tailwind is told to look for class names: a directory that holds none.
 */
const EMPTY_DIR = path.join(SHEET_DIR, 'empty')

/**
 * Tailwind's own plugin.
 */
export const tailwind = (options: { readonly optimize?: boolean } = {}): AcceptedPlugin =>
  tailwindcss({ optimize: false, base: EMPTY_DIR, ...options })

/**
 * Links `tailwindcss` into the `node_modules` of `dir`, so a stylesheet in it can import Tailwind.
 */
export function linkTailwindInto(dir: string): void {
  const installed = path.dirname(createRequire(import.meta.url).resolve('tailwindcss/package.json'))
  mkdirSync(path.join(dir, 'node_modules'), { recursive: true })
  symlinkSync(installed, path.join(dir, 'node_modules/tailwindcss'), 'dir')
}

/**
 * A stylesheet path no other run uses, naming no file on disk.
 */
export const absentSheet = (): string => path.join(SHEET_DIR, `absent-${randomUUID()}.css`)

/**
 * The result of `plugins` over `css`, at a path no other run uses unless `options` gives one.
 */
export async function through(
  plugins: readonly AcceptedPlugin[],
  css: Document | string,
  options: ProcessOptions = {},
): Promise<Result> {
  return postcss([...plugins]).process(css, { from: absentSheet(), ...options })
}

/**
 * A plugin that records the CSS it is given in its `Once`.
 */
export function probe(): { readonly plugin: Plugin; readonly seen: string[] } {
  const seen: string[] = []
  return {
    seen,
    plugin: {
      postcssPlugin: 'probe',
      Once(root) {
        seen.push(root.toString())
      },
    },
  }
}

/**
 * A plugin that writes `@nave flexCol;` for `@mixin m;` as it visits it, as a mixin plugin does.
 */
export const writer: Plugin = {
  postcssPlugin: 'writer',
  AtRule: {
    mixin(atRule: AtRule, { AtRule: Made }) {
      atRule.replaceWith(new Made({ name: 'nave', params: 'flexCol' }))
    },
  },
}

/**
 * A plugin that fills `$x` in with `flexCol` as it visits `@nave`, as a variable plugin does.
 */
export const filler: Plugin = {
  postcssPlugin: 'filler',
  AtRule(atRule) {
    if (atRule.name === 'nave' && atRule.params === '$x') atRule.params = 'flexCol'
  },
}

/**
 * A plugin that removes `.dead` in its `Once`.
 */
export const strip: Plugin = {
  postcssPlugin: 'strip',
  Once(root) {
    root.walkRules('.dead', (rule) => {
      rule.remove()
    })
  },
}

/**
 * A plugin that can work in visitors, as far as its list of hooks says, and does nothing.
 */
export const idle: Plugin = { postcssPlugin: 'idle', prepare: () => ({}) }

/**
 * A plugin that writes an at-rule Tailwind compiles for, in its `Once`.
 */
export const themeWriter: Plugin = {
  postcssPlugin: 'theme-writer',
  Once(root, { AtRule: Made }) {
    root.prepend(new Made({ name: 'theme', nodes: [] }))
  },
}

/**
 * A plugin that puts a new root in place of the one it is given, in its `Once`, as a plugin that
 * compiles another language to CSS does.
 */
export const swap: Plugin = {
  postcssPlugin: 'swap',
  Once(root, { result }) {
    result.root = postcss.parse(root.toString(), { from: result.opts.from })
  },
}

/**
 * A plugin that works once every visitor has run.
 */
export const exit: Plugin = {
  postcssPlugin: 'exit',
  OnceExit() {
    // Having the hook is all this plugin is for.
  },
}

/**
 * A plugin that leaves the root with no `source`, as a root made by hand has none.
 */
export const unsourced: Plugin = {
  postcssPlugin: 'unsourced',
  Once(root) {
    delete root.source
  },
}

/**
 * One stylesheet for each at-rule that makes Tailwind compile, each with a rule that holds a
 * directive.
 */
export const TRIGGER_ROWS: readonly (readonly [string, string])[] = [
  ['@import', "@import 'tailwindcss/theme';\n.a { @nave flex; }"],
  ['@reference', "@reference 'tailwindcss';\n.a { @nave flex; }"],
  ['@theme', '@theme { --color-x: red; }\n.a { @nave flex; }'],
  ['@variant', '.a { @variant hover { color: red; } @nave flex; }'],
  ['@config', "@config './config.mjs';\n.a { @nave flex; }"],
  ['@plugin', "@plugin './plugin.mjs';\n.a { @nave flex; }"],
  ['@apply', "@reference 'tailwindcss';\n.a { @apply underline; }\n.b { @nave flex; }"],
  ['@tailwind', '@tailwind utilities;\n.a { @nave flex; }'],
]

/**
 * Stylesheets that hold a directive beside what else a rule can hold.
 */
export const SHAPE_ROWS: readonly (readonly [string, string])[] = [
  ['b', "@reference 'tailwindcss';\n.a { @apply underline; @nave flex; }"],
  ['b, the other order', "@reference 'tailwindcss';\n.a { @nave flex; @apply underline; }"],
  ['c', "@reference 'tailwindcss';\n.a { @variant hover { color: red } @nave flex; }"],
  [
    'd',
    "@import 'tailwindcss/theme';\n@layer components.consumer { .a { @nave interactive focusRing; } }",
  ],
  ['e', "@import 'tailwindcss/theme';\n.a { @media print { & { @nave flex; } } @nave flexCol; }"],
]

/**
 * Four rules that each hold a problem, in a stylesheet Tailwind compiles.
 */
export const PROBLEM_SHEET = `${TRIGGER}.a { @nave nope; }
@nave flex;
.b { @nave bad flex; }
@keyframes k { to { @nave flex; } }`

/**
 * Two rules whose directives are at 3:3 and 6:3, in a stylesheet Tailwind compiles.
 */
export const LOST_SHEET = `${TRIGGER}.a {
  @nave flex;
}
.b {
  @NAVE block;
}`

/**
 * What a run is rejected with. Fails when it is not.
 */
export async function rejectionOf(run: Promise<unknown>): Promise<unknown> {
  try {
    await run
  } catch (error) {
    return error
  }
  throw new Error('the stylesheet was expected to fail')
}

/**
 * A syntax that reads a stylesheet with its `//` lines blanked and keeps the text as it was given,
 * as an SCSS syntax does.
 */
export const LINE_COMMENTS = {
  parse: (css: string | { toString(): string }, options?: ProcessOptions) => {
    const text = css.toString()
    const root = postcss.parse(text.replaceAll(/\/\/.*/g, ''), options)
    ;(root.source!.input as { css: string }).css = text
    return root
  },
  stringify: postcss.stringify,
} as NonNullable<ProcessOptions['syntax']>
