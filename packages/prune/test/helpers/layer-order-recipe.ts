/**
 * The apps the layer-order recipe rows build: the fences of core's `Layer order on Next.js`
 * section placed in a real Next.js app, with two probe elements whose computed `display` says
 * whether Nave's layer order held. `#probe-o` is `display: block` in `@layer overrides` and
 * `#probe-c` is `display: block` in `@layer components.consumer`; both wear the atom
 * `nave-hidden`, `display: none` in `@layer atomic`. When the order holds, both compute `block`;
 * when it is inverted, the atom lands above them and both compute `none`.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Verdict } from './layer-order-probes.ts'
import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { fencesOf, headingsOf, sectionOf } from '../support/readme.ts'
import { computed, withPage } from './chromium.ts'
import { CORE_POSTCSS, PLAIN_CONFIG } from './layer-order-next-apps.ts'
import { measureNested } from './layer-order-probes-browser.ts'
import { CX, nestedFiles, verdictOf } from './layer-order-probes.ts'
import { CORE_ROOT } from './next-app.ts'
import { nextRootOf } from './next-cells.ts'

const SECTION_TITLE = 'Layer order on Next.js'

const LAYERS_IMPORT = "@import url('@navecss/core/layers');"

export type { Verdict } from './layer-order-probes.ts'
import { createUnorderedApp } from './unordered-app.ts'

export interface Measurement {
  /**
   * The computed `display` of `#probe-o` and of `#probe-c`.
   */
  readonly display: { readonly consumer: string; readonly overrides: string }
  /**
   * The stylesheets of the served page in document order: a file's name, or `<style>` for an
   * inline one.
   */
  readonly sheets: readonly string[]
  readonly verdict: Verdict
  /**
   * The verdict read on `/nested`, a route whose own layout imports a stylesheet that declares
   * layers. Present for the two root-layout fixtures, which have one.
   */
  readonly nested?: Verdict | undefined
}

export interface Recipe {
  /**
   * The `css` fence of a CSS Module, which restates the order.
   */
  readonly cardModule: string
  /**
   * The `tsx` fence of `pages/_document`.
   */
  readonly document: string
  /**
   * The import lines of the first `tsx` fence, in the fence's order.
   */
  readonly layoutImports: readonly string[]
}

/**
 * The text of core's README, as it is on disk.
 */
function coreReadme(): string {
  return readFileSync(path.join(CORE_ROOT, 'README.md'), 'utf8')
}

/**
 * The fences of the section, read from `readme`. Fails with a message naming the section when the
 * README has none, and naming the fence when the section lacks one.
 */
export function recipeOf(readme: string = coreReadme()): Recipe {
  const headings = headingsOf(readme)
  if (headings.every((heading) => heading.title !== SECTION_TITLE)) {
    throw new Error(`core's README has no "### ${SECTION_TITLE}" section`)
  }
  const fences = fencesOf(sectionOf(readme, headings, SECTION_TITLE))
  const need = (what: string, found: string | undefined): string => {
    if (found === undefined) throw new Error(`the "${SECTION_TITLE}" section has no ${what} fence`)
    return found
  }
  const layout = fences.find((fence) => fence.language === 'tsx')?.body
  const layoutImports = need('first tsx', layout)
    .split('\n')
    .filter((line) => line.startsWith('import '))
  if (layoutImports.length < 2) {
    throw new Error(`the first tsx fence of "${SECTION_TITLE}" has fewer than two import lines`)
  }
  return {
    layoutImports,
    cardModule: need(
      'CSS Module',
      fences.find((fence) => fence.language === 'css' && fence.body.includes('.module.css'))?.body,
    ),
    document: need(
      '_document',
      fences.find((fence) => fence.body.includes("from 'next/document'"))?.body,
    ),
  }
}

export type Fixture =
  'import-first' | 'import-last' | 'document' | 'document-bare' | 'module' | 'module-bare'

const PROBE_O_CSS = '@layer overrides {\n  #probe-o {\n    display: block;\n  }\n}\n'
const PROBE_C_CSS = '@layer components.consumer {\n  #probe-c {\n    display: block;\n  }\n}\n'
const SETUP_CSS = "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n"

const PROBES = [
  '<div id="probe-o" className={cx(\'hidden\')} />',
  '<div id="probe-c" className={cx(\'hidden\')} />',
]

/**
 * A root layout that has the imports and renders `body` around `children`.
 */
function layoutOf(imports: readonly string[], body: string): string {
  return [
    ...imports,
    '',
    'export default function RootLayout({ children }) {',
    `  return <html lang="en"><body>${body}</body></html>`,
    '}',
    '',
  ].join('\n')
}

/**
 * The files of an App Router app whose `Header` brings the two probe stylesheets and whose root
 * layout has the recipe's imports, in the recipe's order or reversed.
 */
function importFiles(recipe: Recipe, isReversed: boolean): Record<string, string> {
  const imports = isReversed ? recipe.layoutImports.toReversed() : recipe.layoutImports
  return {
    'app/app.css': SETUP_CSS,
    'app/header.css': PROBE_O_CSS + PROBE_C_CSS,
    'app/header.jsx': `import './header.css'\n${CX}\n\nexport function Header() {\n  return <header>${PROBES.join('')}</header>\n}\n`,
    'app/layout.jsx': layoutOf(imports, '<Header />{children}'),
    'app/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
    ...nestedFiles(),
  }
}

/**
 * The recipe's CSS Module with a `.probeC` rule added inside its `@layer components.consumer`
 * block, which is the fence's last block: the probe has to be a local class, since a CSS Module
 * rule needs one.
 */
function cardModuleOf(recipe: Recipe, isRestated: boolean): string {
  const text = recipe.cardModule.trimEnd()
  const close = text.lastIndexOf('}')
  const withProbe = `${text.slice(0, close)}  .probeC {\n    display: block;\n  }\n}\n`
  return isRestated ? withProbe : withProbe.replace(LAYERS_IMPORT, '').trimStart()
}

/**
 * The files of an App Router app whose `Card` has two CSS Modules, each in its own layer, and
 * whose root layout imports `Card` ahead of `app.css`. The modules open with the restating
 * `@import` unless `isRestated` is false.
 */
function moduleFiles(recipe: Recipe, isRestated: boolean): Record<string, string> {
  const probeO = `${isRestated ? `${LAYERS_IMPORT}\n\n` : ''}@layer overrides {\n  .probeO {\n    display: block;\n  }\n}\n`
  return {
    'app/app.css': SETUP_CSS,
    'app/card.module.css': cardModuleOf(recipe, isRestated),
    'app/probe-o.module.css': probeO,
    'app/card.jsx': [
      "import styles from './card.module.css'",
      "import overrides from './probe-o.module.css'",
      CX,
      '',
      'export function Card() {',
      '  return (',
      '    <section className={styles.root}>',
      '      <div id="probe-o" className={`${cx(\'hidden\')} ${overrides.probeO}`} />',
      '      <div id="probe-c" className={`${cx(\'hidden\')} ${styles.probeC}`} />',
      '    </section>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'app/layout.jsx': layoutOf(
      ["import { Card } from './card'", "import './app.css'"],
      '<Card />{children}',
    ),
    'app/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
  }
}

/**
 * The files of a Pages Router app: `_document` from the recipe, with or without its `<style>`
 * element, and `_app` importing the probe stylesheets first and Nave's CSS after.
 */
function documentFiles(recipe: Recipe, hasStatement: boolean): Record<string, string> {
  const document = hasStatement
    ? recipe.document
    : recipe.document.replace(/\s*<style>[\s\S]*?<\/style>/u, '')
  if (!hasStatement && document === recipe.document) {
    throw new Error('the _document fence has no <style> element to remove')
  }
  return {
    'pages/_document.jsx': `${document}\n`,
    'pages/_app.jsx': [
      "import '../styles/probe-o.css'",
      "import '../styles/probe-c.css'",
      "import '../styles/nave.css'",
      '',
      'export default function App({ Component, pageProps }) {',
      '  return <Component {...pageProps} />',
      '}',
      '',
    ].join('\n'),
    'pages/index.jsx': `${CX}\n\nexport default function Page() {\n  return <main>${PROBES.join('')}</main>\n}\n`,
    'styles/probe-o.css': PROBE_O_CSS,
    'styles/probe-c.css': PROBE_C_CSS,
    'styles/nave.css': SETUP_CSS,
  }
}

const FILES: Record<Fixture, (recipe: Recipe) => Record<string, string>> = {
  document: (recipe) => documentFiles(recipe, true),
  'document-bare': (recipe) => documentFiles(recipe, false),
  'import-first': (recipe) => importFiles(recipe, false),
  'import-last': (recipe) => importFiles(recipe, true),
  module: (recipe) => moduleFiles(recipe, true),
  'module-bare': (recipe) => moduleFiles(recipe, false),
}

/**
 * The stylesheets the HTML names, in document order: a link's file name, or `<style>`.
 */
function sheetsOf(html: string): string[] {
  const names: string[] = []
  for (const match of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>|<style[ >]/gu)) {
    const href = /href="([^"]*)"/u.exec(match[0])?.[1]
    names.push(href === undefined ? '<style>' : (href.split('/').at(-1) ?? href))
  }
  return names
}

/**
 * Builds the fixture on the cell, serves it with `next start`, loads `/` in Chromium and reads the
 * two probes' computed `display`. The build uses no `withNave()` and core's own PostCSS plugin
 * (which keeps every atom and leaves the layer order as it is): `withNave()` stops a build whose
 * App Router route is inverted, and these rows need the browser's verdict on exactly those builds,
 * the inverted controls included. Fails, naming both values, when they are neither both `block`
 * nor both `none`. The app is removed whatever happens.
 */
export async function measure(
  cell: Cell,
  fixture: Fixture,
  recipe: Recipe = recipeOf(),
): Promise<Measurement> {
  const app: NextApp = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({ 'postcss.config.mjs': CORE_POSTCSS })
    if (fixture.startsWith('document')) app.delete('app')
    app.write(FILES[fixture](recipe))
    const build = await app.next(['build', ...cell.flags])
    if (build.code !== 0)
      throw new Error(`${fixture} on ${cell.name}: next build failed:\n${build.output}`)
    const server = await app.start()
    try {
      const page = await server.get('/')
      const sheets = sheetsOf(page.text)
      const display = await withPage(async (page) => {
        await page.goto(server.origin)
        return {
          overrides: await computed(page, '#probe-o', 'display'),
          consumer: await computed(page, '#probe-c', 'display'),
        }
      })
      const hasNested = fixture === 'import-first' || fixture === 'import-last'
      const nested = hasNested ? await measureNested(server.origin) : undefined
      const verdict = verdictOf(display)
      if (verdict === undefined) {
        throw new Error(
          `${fixture} on ${cell.name}: the probes are neither held nor inverted: #probe-o computes "${display.overrides}", #probe-c computes "${display.consumer}"; stylesheets in order: ${sheets.join(', ')}`,
        )
      }
      return { display, nested, sheets, verdict }
    } finally {
      await server.stop()
    }
  } finally {
    await app.remove()
  }
}
