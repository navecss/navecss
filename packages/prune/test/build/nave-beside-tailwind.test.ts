/**
 * AC-nave-beside-tailwind-09: `@nave` in the stylesheets Tailwind CSS 4 compiles, on a real
 * `next build` and `next dev` with both bundlers, through each of Nave's two PostCSS plugins.
 * Listed first, every `@nave` expands: in Tailwind's own stylesheet, a CSS Module and a Sass one,
 * on the App Router and the Pages Router. Listed last, the build stops and names each one, and it
 * passes on the same `.next` once only the order is corrected.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { DevServer } from '../helpers/next-dev.ts'

import { createNextApp, isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { type Cell, cells } from '../helpers/next-cells.ts'
import { configOf } from '../helpers/order-remover.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { linkTailwind } from '../helpers/tailwind.ts'

const TIMEOUT = 900_000
const SKIP =
  SKIP_REASON ?? skipReason(isBesideNext('sass') ? undefined : 'sass is not installed beside next')

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

type Plugin = '@navecss/core/postcss' | '@navecss/prune/postcss'
const PLUGINS: readonly Plugin[] = ['@navecss/core/postcss', '@navecss/prune/postcss']
const ROWS = PLUGINS.flatMap((plugin) =>
  cells(['newest']).map((cell): [string, string, Plugin, Cell] => [
    plugin,
    cell.name,
    plugin,
    cell,
  ]),
)

const TAILWIND = '@tailwindcss/postcss'
const listedFirst = (plugin: Plugin): string => configOf([plugin, TAILWIND])
const listedLast = (plugin: Plugin): string => configOf([TAILWIND, plugin])

const ORDER_LINE =
  '@layer theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides;'

/**
 * A module stylesheet that Tailwind compiles, with one class whose only `flex-direction` is the
 * directive's.
 */
const moduleSheet = (name: string): string =>
  `@reference 'tailwindcss';\n.${name} {\n  @apply underline;\n  @nave flexCol;\n}\n`

/**
 * The class each stylesheet declares, and no other does.
 */
const CLASSES = ['fromSheet', 'fromModule', 'fromSass', 'fromPagesModule', 'fromPagesSass']
const APP_CLASSES = CLASSES.slice(0, 3)
const PAGES_CLASSES = ['fromSheet', ...CLASSES.slice(3)]

const FILES: Readonly<Record<string, string>> = {
  'app/tailwind.css': `${ORDER_LINE}\n@import 'tailwindcss';\n.fromSheet {\n  @nave flexCol;\n}\n`,
  'app/layout.jsx': [
    "import './tailwind.css'",
    "import './globals.css'",
    '',
    'export default function RootLayout({ children }) {',
    '  return (',
    '    <html lang="en">',
    '      <body>{children}</body>',
    '    </html>',
    '  )',
    '}',
    '',
  ].join('\n'),
  'app/card.module.css': moduleSheet('fromModule'),
  'app/card.module.scss': `// a comment only Sass reads\n${moduleSheet('fromSass')}`,
  'app/page.jsx': [
    "import css from './card.module.css'",
    "import sass from './card.module.scss'",
    '',
    'export default function Page() {',
    '  return <p className={`fromSheet ${css.fromModule} ${sass.fromSass}`} />',
    '}',
    '',
  ].join('\n'),
  'pages/_app.jsx': [
    "import '../app/tailwind.css'",
    '',
    'export default function App({ Component, pageProps }) {',
    '  return <Component {...pageProps} />',
    '}',
    '',
  ].join('\n'),
  'pages/old.module.css': moduleSheet('fromPagesModule'),
  'pages/old.module.scss': `// a comment only Sass reads\n${moduleSheet('fromPagesSass')}`,
  'pages/old.jsx': [
    "import css from './old.module.css'",
    "import sass from './old.module.scss'",
    '',
    'export default function Old() {',
    '  return <p className={`fromSheet ${css.fromPagesModule} ${sass.fromPagesSass}`} />',
    '}',
    '',
  ].join('\n'),
}

/**
 * The app, its PostCSS config listing the two plugins as given.
 */
function appWith(plugin: Plugin, config: string): NextApp {
  const app =
    plugin === '@navecss/prune/postcss' ? createNextApp() : createNextApp('export default {}\n')
  apps.push(app)
  linkTailwind(app)
  app.linkBesideNext('sass')
  app.write({ ...FILES, 'postcss.config.mjs': config })
  return app
}

/**
 * The classes of `names` whose rule in `css` does not declare what the directive stands for, in the
 * rule itself or in the `& {}` Tailwind nests it in after an `@apply`.
 */
const missingFrom = (css: string, names: readonly string[]): string[] =>
  names.filter(
    (name) =>
      !new RegExp(String.raw`${name}(?![a-z])[^{}]*\{[^}]*flex-direction:\s*column`, 'u').test(css),
  )

/**
 * What the dev server sends for `route`: the CSS it links and its scripts, which is where webpack
 * puts a Pages Router page's CSS.
 */
async function sentFor(server: DevServer, route: string): Promise<string> {
  const { text } = await server.get(route)
  const sources = text
    .matchAll(/<script[^>]*\ssrc="([^"]+)"/gu)
    .map((match) => match[1]!)
    .toArray()
  const scripts = await Promise.all(sources.map((source) => server.get(source)))
  return [await server.css(route), ...scripts.map((script) => script.text)].join('\n')
}

const removedText = (plugin: Plugin): string =>
  `Tailwind CSS removed this directive before Nave could expand it. List ${plugin} before @tailwindcss/postcss in your PostCSS config.`

describe.skipIf(SKIP !== undefined)(
  `AC-nave-beside-tailwind-09: @nave beside Tailwind CSS 4 on a real Next.js app${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    it.each(ROWS)(
      'AC-nave-beside-tailwind-09: %s listed first, %s: next build writes the declarations of every kind of stylesheet',
      async (_plugin, _cell, plugin, cell) => {
        const app = appWith(plugin, listedFirst(plugin))
        const run = await app.next(['build', ...cell.flags])

        expect(run.code, run.output).toBe(0)
        expect(missingFrom(app.builtCss(), CLASSES)).toEqual([])
      },
      TIMEOUT,
    )

    it.each(ROWS)(
      'AC-nave-beside-tailwind-09: %s listed first, %s: next dev serves them, and serves an edit to one',
      async (_plugin, _cell, plugin, cell) => {
        const app = appWith(plugin, listedFirst(plugin))
        const server = await app.dev([...cell.flags])

        expect(missingFrom(await server.css('/'), APP_CLASSES)).toEqual([])
        expect(missingFrom(await sentFor(server, '/old'), PAGES_CLASSES)).toEqual([])

        const edited = FILES['app/tailwind.css']!.replace('@nave flexCol', '@nave flexCol hidden')
        const edit = (): void => {
          app.write({ 'app/tailwind.css': edited })
        }
        edit()
        await server.untilCss('/', 'display: none', { rewrite: edit })
        expect(missingFrom(await server.css('/'), APP_CLASSES)).toEqual([])
      },
      TIMEOUT,
    )

    it.each(ROWS)(
      'AC-nave-beside-tailwind-09: %s listed last, %s: next build stops and names a stylesheet, and passes once only the order is corrected',
      async (_plugin, _cell, plugin, cell) => {
        const app = appWith(plugin, listedLast(plugin))
        const stopped = await app.next(['build', ...cell.flags])

        expect(stopped.code, stopped.output).not.toBe(0)
        expect(stopped.output).toContain(removedText(plugin))
        expect(stopped.output).toMatch(/(?:app|pages)\/[\w.]+\.s?css/u)

        app.write({ 'postcss.config.mjs': listedFirst(plugin) })
        const corrected = await app.next(['build', ...cell.flags])

        expect(corrected.code, corrected.output).toBe(0)
        expect(missingFrom(app.builtCss(), CLASSES)).toEqual([])
      },
      TIMEOUT,
    )
  },
)
