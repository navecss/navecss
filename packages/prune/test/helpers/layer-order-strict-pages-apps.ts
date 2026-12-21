/**
 * The Pages Router apps of the real-build rows of `uncheckedLayerOrder`: an app of the Pages Router
 * alone, and the mixed app whose Pages Router loads Nave's CSS and whose App Router uses none.
 * Not a test file and registers no tests.
 */
import type { NextApp } from './next-app.ts'

import { PROBE_CSS, SETUP_CSS, STATEMENT } from './layer-order-next-apps.ts'
import { CX } from './layer-order-probes.ts'

const PAGE = 'export default function Page() {\n  return <main />\n}\n'

/**
 * Makes `app/layout` and `app/page` of the app absent, for an app of route groups.
 */
function withoutRootFiles(app: NextApp): void {
  app.delete('app/layout.jsx')
  app.delete('app/page.jsx')
}

/**
 * The route table a Pages Router app of one page: `_app` imports the probe stylesheet first and
 * Nave's after, `_document` carries the inline statement.
 */
export function pagesFiles(route: string): Record<string, string> {
  const probes =
    '<div id="probe-o" className={cx(\'hidden\')} /><div id="probe-c" className={cx(\'hidden\')} />'
  return {
    'pages/_document.jsx': [
      "import { Head, Html, Main, NextScript } from 'next/document'",
      '',
      'export default function Document() {',
      '  return (',
      '    <Html lang="en">',
      `      <Head><style>{${JSON.stringify(STATEMENT)}}</style></Head>`,
      '      <body><Main /><NextScript /></body>',
      '    </Html>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'pages/_app.jsx': [
      "import '../styles/probes.css'",
      "import '../styles/nave.css'",
      '',
      'export default function App({ Component, pageProps }) {',
      '  return <Component {...pageProps} />',
      '}',
      '',
    ].join('\n'),
    [`pages${route === '/' ? '/index' : route}.jsx`]: `${CX}\n\nexport default function Page() {\n  return <main>${probes}</main>\n}\n`,
    'styles/probes.css': PROBE_CSS,
    'styles/nave.css': SETUP_CSS,
  }
}

/**
 * An app of the Pages Router alone: no `app` directory.
 */
export function writePagesOnly(app: NextApp): void {
  app.delete('app')
  app.write(pagesFiles('/'))
}

const ABOUT_ONLY_PAGE = `${CX}\n\nexport default function Page() {\n  return <main className={cx('flex')} />\n}\n`

/**
 * An app of the Pages Router with one App Router route handler, `app/api/route.js`, and no App
 * Router page or layout.
 */
export function writeHandlerApp(app: NextApp): void {
  writePagesOnly(app)
  app.write({
    'app/api/route.js': 'export function GET() {\n  return new Response("ok")\n}\n',
  })
}

/**
 * An app whose Pages Router loads Nave's CSS (`_app` imports it, one page calls `cx('flex')`) and
 * whose App Router has a root layout, a page and `/about`, none of them with CSS.
 */
export function writeMixed(app: NextApp): void {
  app.delete('app/globals.css')
  app.write({
    'pages/_app.jsx': [
      "import '../styles/nave.css'",
      '',
      'export default function App({ Component, pageProps }) {',
      '  return <Component {...pageProps} />',
      '}',
      '',
    ].join('\n'),
    'pages/legacy.jsx': ABOUT_ONLY_PAGE,
    'styles/nave.css': SETUP_CSS,
    'app/layout.jsx':
      'export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  )\n}\n',
    'app/page.jsx': PAGE,
    'app/about/page.jsx': PAGE,
  })
}

/**
 * The mixed app with the fix its stop text names: `@navecss/core/layers` is the only CSS import of
 * the root layout.
 */
export function writeMixedFixed(app: NextApp): void {
  writeMixed(app)
  app.write({ 'app/layout.jsx': bareLayout("import '@navecss/core/layers'\n\n") })
}

/**
 * A root layout with no CSS of its own, after `head` (an import line, or nothing).
 */
function bareLayout(head: string): string {
  return [
    `${head}export default function RootLayout({ children }) {`,
    '  return (',
    '    <html lang="en">',
    '      <body>{children}</body>',
    '    </html>',
    '  )',
    '}',
    '',
  ].join('\n')
}

/**
 * The mixed app with two App Router root layouts, `(a)` and `(b)`, each with a page and no CSS,
 * and the fix in `(a)` only.
 */
export function writeTwoRoots(app: NextApp): void {
  writeMixed(app)
  withoutRootFiles(app)
  app.delete('app/about')
  app.write({
    'app/(a)/layout.jsx': bareLayout("import '@navecss/core/layers'\n\n"),
    'app/(a)/page.jsx': PAGE,
    'app/(b)/layout.jsx': bareLayout(''),
    'app/(b)/b/page.jsx': PAGE,
  })
}
