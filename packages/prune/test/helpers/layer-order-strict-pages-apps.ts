/**
 * The Pages Router apps of the real-build rows of `uncheckedLayerOrder`: an app of the Pages Router
 * alone, and the mixed app whose Pages Router loads Nave's CSS and whose App Router loads a Sass
 * file of its own, which prune does not read.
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

const OWN_SASS = '$ink: red;\n.own {\n  color: $ink;\n}\n'
const SASS_IMPORT = "import './own.scss'"

/**
 * An app whose Pages Router loads Nave's CSS (`_app` imports it, one page calls `cx('flex')`) and
 * whose App Router has a root layout that imports a Sass file of its own, a page and `/about`.
 * Nothing then shows that the App Router loads none of Nave's CSS.
 */
export function writeMixed(app: NextApp): void {
  app.linkBesideNext('sass')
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
    'app/own.scss': OWN_SASS,
    'app/layout.jsx': bareLayout(`${SASS_IMPORT}\n\n`),
    'app/page.jsx': PAGE,
    'app/about/page.jsx': PAGE,
  })
}

const FIX = "import '@navecss/core/layers'"

/**
 * The mixed app with the fix its stop text names: `@navecss/core/layers` is the first CSS import of
 * the root layout.
 */
export function writeMixedFixed(app: NextApp): void {
  writeMixed(app)
  app.write({ 'app/layout.jsx': bareLayout(`${FIX}\n${SASS_IMPORT}\n\n`) })
}

/**
 * A root layout after `head`, its import lines.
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
 * The mixed app with two App Router root layouts, `(a)` and `(b)`, each with a page and the
 * Sass file, and the fix in `(a)` only.
 */
export function writeTwoRoots(app: NextApp): void {
  writeMixed(app)
  withoutRootFiles(app)
  app.delete('app/about')
  app.write({
    'app/(a)/own.scss': OWN_SASS,
    'app/(a)/layout.jsx': bareLayout(`${FIX}\n${SASS_IMPORT}\n\n`),
    'app/(a)/page.jsx': PAGE,
    'app/(b)/own.scss': OWN_SASS,
    'app/(b)/layout.jsx': bareLayout(`${SASS_IMPORT}\n\n`),
    'app/(b)/b/page.jsx': PAGE,
  })
}
