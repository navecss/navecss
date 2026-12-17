/**
 * The Vite page apps of the layer order criteria, each named as the criteria name it. Every page
 * carries the two probes: `#probe-o` and `#probe-c` carry `nave-hidden` (atomic `display: none`),
 * and the page's own stylesheet sets `#probe-o { display: block }` in `@layer overrides` and
 * `#probe-c { display: block }` in `@layer components.consumer`. The order statement an inline
 * fix writes is the one the README's Vite fence prints, read at test time. Not a test file.
 */
import type { PageApp } from './layer-order-vite.ts'

import { layersStatement } from './astro-readme.ts'
import { readTracked, viteStatement } from './layer-order-fences.ts'
import { APP_CSS } from './used-atoms-app.ts'

export const EXTERNAL = 'https://cdn.example.test/ext.css'
export const EXTERNAL_B = 'https://cdn.example.test/b.css'

/**
 * The other site's stylesheet the rows serve: it registers `overrides`.
 */
const SERVED = { [EXTERNAL]: '@layer overrides;', [EXTERNAL_B]: '@layer overrides;' }

const PROBES =
  '<div id="probe-o" class="nave-hidden"></div><div id="probe-c" class="nave-hidden"></div>'

const USES_HIDDEN = "import { cx } from '@navecss/core/cx'\nconsole.log(cx('hidden'))\n"

/**
 * The page's own stylesheet: both probes, the consumer's layer first.
 */
export const COMPONENTS_CSS =
  '@layer components.consumer {\n  #probe-c { display: block; }\n}\n@layer overrides {\n  #probe-o { display: block; }\n}\n'

/**
 * The statement of the README's Vite fence, as a `<style>`.
 */
export function inlineStatement(): string {
  return `<style>${viteStatement(readTracked('packages/core/README.md'))}</style>`
}

/**
 * An `index.html` with `head` first in `<head>` and `body` after the probes, loading `src/main.ts`.
 */
export function pageHtml(head = '', body = ''): string {
  return `<!doctype html><html><head><meta charset="utf-8">${head}</head><body>${PROBES}${body}<script type="module" src="/src/main.ts"></script></body></html>`
}

/**
 * The entry module importing `imports` in order, then reading the atom the probes use.
 */
export function mainOf(...imports: string[]): string {
  return `${imports.map((specifier) => `import '${specifier}'`).join('\n')}\n${USES_HIDDEN}`
}

/**
 * A page app of `index.html`, the entry's imports and the stylesheets, plus `files`.
 */
export function pageApp(
  html: string,
  imports: readonly string[],
  files: Readonly<Record<string, string>> = {},
): PageApp {
  return {
    files: {
      'index.html': html,
      'src/main.ts': mainOf(...imports),
      'src/app.css': APP_CSS,
      'src/components.css': COMPONENTS_CSS,
      ...files,
    },
    external: SERVED,
  }
}

/**
 * `app.css` opens with the layers entry and Nave, then the components: the order holds.
 */
export const good = (): PageApp => pageApp(pageHtml(), ['./app.css', './components.css'])

/**
 * The components first, `app.css` after: the page is inverted.
 */
export const bad = (head = '', body = ''): PageApp =>
  pageApp(pageHtml(head, body), ['./components.css', './app.css'])

/**
 * The layers entry first from JavaScript, the components, Nave last: the order holds.
 */
export const jsfirst = (
  head = '',
  body = '',
  files: Readonly<Record<string, string>> = {},
): PageApp =>
  pageApp(
    pageHtml(head, body),
    ['@navecss/core/layers', './components.css', '@navecss/core'],
    files,
  )

/**
 * `bad` with the README's inline statement first in `<head>`.
 */
export const inline = (): PageApp => bad(inlineStatement())

/**
 * `bad` with the inline statement in `<body>`, after the stylesheet link Vite writes in `<head>`.
 */
export const inlineLate = (): PageApp => bad('', inlineStatement())

/**
 * `<head>` links `src/extra.css`, which registers `overrides`, and the entry imports the layers
 * entry first; `head` goes ahead of that link.
 */
export const linked = (head = ''): PageApp =>
  pageApp(
    pageHtml(`${head}<link rel="stylesheet" href="/src/extra.css">`),
    ['@navecss/core/layers', '@navecss/core', './consumer.css'],
    {
      'src/extra.css': '@layer overrides {\n  #probe-o { display: block; }\n}\n',
      'src/consumer.css': '@layer components.consumer {\n  #probe-c { display: block; }\n}\n',
    },
  )

/**
 * `app2.css` written as `app2`, then a stylesheet registering `overrides`.
 */
function importsPage(app2: string, head = ''): PageApp {
  return pageApp(pageHtml(head), ['./app2.css', './components.css'], { 'src/app2.css': app2 })
}

/**
 * `fi`: an `@import` of another site's stylesheet above the layers entry and Nave.
 */
export const fi = (head = ''): PageApp =>
  importsPage(
    `@import url('${EXTERNAL}');\n@import url('@navecss/core/layers');\n@import url('@navecss/core');\n`,
    head,
  )

/**
 * `fi` with the layers `@import` written above the other site's.
 */
export const fiLayersFirst = (): PageApp =>
  importsPage(
    `@import url('@navecss/core/layers');\n@import url('${EXTERNAL}');\n@import url('@navecss/core');\n`,
  )

/**
 * The literal order statement, then an `@import` of another site's stylesheet, then Nave.
 */
export const statementThenImport = (): PageApp =>
  importsPage(
    `${viteStatement(readTracked('packages/core/README.md'))}\n@import url('${EXTERNAL}');\n@import url('@navecss/core');\n`,
  )

/**
 * The files AC-12's rows link: `public/reg.css` and `public/late.css` register `overrides`,
 * `public/layers.css` registers all seven, and `src/extra.css` is a source file registering
 * `overrides`.
 */
export const HEAD_FILES = {
  'src/extra.css': '@layer overrides {\n  #probe-o { display: block; }\n}\n',
  'public/reg.css': '@layer overrides;\n',
  'public/late.css': '@layer overrides;\n',
  'public/layers.css': `${layersStatement()}\n`,
}

/**
 * `jsfirst` with one extra element in `<head>` (or in `<body>`), and the public files.
 */
export const jsfirstWith = (head: string, body = ''): PageApp => jsfirst(head, body, HEAD_FILES)

/**
 * `plain`: only a consumer's own `@layer vendor`, no Nave CSS.
 */
export const plain = (): PageApp => ({
  files: {
    'index.html': pageHtml(),
    'src/main.ts': "import './plain.css'\n",
    'src/plain.css': '@layer vendor {\n  body { margin: 0; }\n}\n',
  },
})

/**
 * `plain` with `overrides` registered ahead of Nave's layers.
 */
export const plainInverted = (): PageApp =>
  pageApp(pageHtml(), ['./plain.css', './app.css'], {
    'src/plain.css':
      '@layer vendor {\n  body { margin: 0; }\n}\n@layer overrides {\n  #probe-o { display: block; }\n}\n',
  })

/**
 * `none-linked`: a stylesheet link and no Nave CSS.
 */
export const noneLinked = (): PageApp => ({
  files: {
    'index.html': pageHtml('<link rel="stylesheet" href="/plain.css">'),
    'src/main.ts': 'console.log(1)\n',
    'public/plain.css': 'body { margin: 0; }\n',
  },
})

/**
 * The HTML loads `staticImports`; a lazily imported module imports `lazyImports` and then sets
 * `globalThis.lazyDone`.
 */
function lazyPage(
  staticImports: readonly string[],
  lazyImports: readonly string[],
  files: Readonly<Record<string, string>> = {},
  head = '',
): PageApp {
  return {
    files: {
      'index.html': pageHtml(head),
      'src/main.ts': `${staticImports.map((specifier) => `import '${specifier}'`).join('\n')}\n${USES_HIDDEN}import('./lazy.ts')\n`,
      'src/lazy.ts': `${lazyImports.map((specifier) => `import '${specifier}'`).join('\n')}\nObject.assign(globalThis, { lazyDone: true })\n`,
      'src/app.css': APP_CSS,
      'src/components.css': COMPONENTS_CSS,
      'src/consumer.css': '@layer components.consumer {\n  #probe-c { display: block; }\n}\n',
      'src/tokens-only.css':
        '@layer tokens.defaults {\n  :root { --x: 1; }\n}\n@layer tokens.presets {\n  :root { --y: 1; }\n}\n',
      ...files,
    },
  }
}

/**
 * AC-46's pages: (a) a consumer stylesheet in the HTML, Nave's CSS lazily; (b) every stylesheet
 * lazily; (c) all seven in the HTML; (d) only the two token layers in the HTML; (e) only
 * `tokens.presets` in the HTML, Nave's CSS lazily; (f) the order statement linked under
 * `media="print"`, then row a; and row a with Nave's layers first in the entry.
 */
export const somePages = {
  a: (): PageApp => lazyPage(['./consumer.css'], ['./app.css']),
  b: (): PageApp => lazyPage([], ['./app.css', './components.css']),
  c: (): PageApp => lazyPage(['./app.css', './components.css'], []),
  d: (): PageApp => lazyPage(['./tokens-only.css'], ['./app.css', './components.css']),
  e: (): PageApp =>
    lazyPage(['./presets-only.css'], ['./app.css', './components.css'], {
      'src/presets-only.css': '@layer tokens.presets {\n  :root { --y: 1; }\n}\n',
    }),
  f: (): PageApp =>
    lazyPage(
      ['./consumer.css'],
      ['./app.css'],
      { 'public/layers.css': `${layersStatement()}\n` },
      '<link rel="stylesheet" href="/layers.css" media="print">',
    ),
  aFixed: (): PageApp => lazyPage(['@navecss/core/layers', './consumer.css'], ['@navecss/core']),
}

/**
 * AC-48's Vite pages: the entry registers `components.consumer` before Nave's layers (as `bad`
 * does), and `extra`, ahead of it in `<head>`, holds the order statement where the browser may not
 * apply it. With `isFixed`, the entry imports the layers entry first.
 */
export function conditionPage(extra: string, isFixed = false): PageApp {
  const imports = ['./components.css', './app.css']
  return pageApp(pageHtml(extra), isFixed ? ['@navecss/core/layers', ...imports] : imports, {
    'public/layers.css': `${layersStatement()}\n`,
  })
}

/**
 * A page whose first stylesheet is `offender` (which registers `overrides`, setting `#probe-o`),
 * then Nave; with `isFixed`, the layers entry is imported first.
 */
export function offenderPage(offender: string, isFixed = false): PageApp {
  const imports = ['./offender.css', './app.css', './components.css']
  return pageApp(pageHtml(), isFixed ? ['@navecss/core/layers', ...imports] : imports, {
    'src/offender.css': offender,
  })
}

/**
 * AC-40 row d: a stylesheet linked with `media="print"` that registers `overrides`, ahead of the
 * entry's stylesheet. The entry already imports the layers entry first, so the fix that clears it
 * is the README's inline statement first in `<head>`.
 */
export function printLinkedPage(isFixed = false): PageApp {
  const link = '<link rel="stylesheet" href="/reg.css" media="print">'
  return jsfirstWith(isFixed ? `${inlineStatement()}${link}` : link)
}
