/**
 * The apps the order statement's real-build rows build (AC-layer-order-statement-07 and -11), as
 * files. Not a test file and registers no tests. It reaches no browser.
 */
import { markOf } from './layer-order-cssom.ts'
import { CX } from './layer-order-probes.ts'

const HIDDEN = "className={cx('hidden')}"

/**
 * The page of an app whose root layout has Nave's CSS: it imports a CSS Module that puts a rule in
 * `components.consumer`, and renders the two probes.
 */
export const MODULE_PAGE: Readonly<Record<string, string>> = {
  'app/card.module.css': '@layer components.consumer {\n  .x {\n    @nave flex;\n  }\n}\n',
  'app/page.jsx': [
    CX,
    "import styles from './card.module.css'",
    '',
    'export default function Page() {',
    '  return (',
    '    <main className={styles.x}>',
    `      <p id="probe-o" ${HIDDEN} />`,
    `      <p id="probe-c" ${HIDDEN} />`,
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n'),
}

/**
 * The CSS Module of a page, in plain CSS, in the color given.
 */
export const cssModule = (color: string): string =>
  `${markOf('module')}@layer components.consumer {\n  .root {\n    color: ${color};\n  }\n}\n`

/**
 * The CSS Module of a page, in Sass, in the color given and with `atom` in its `@nave`.
 */
export const sassModule = (color: string, atom = 'flex'): string =>
  `// Sass drops this line.\n$ink: ${color};\n${markOf('sass')}@layer components.consumer {\n  .root {\n    color: $ink;\n    @nave ${atom};\n  }\n}\n`

/**
 * A page whose `main` wears the class of the CSS Module `file`.
 */
const pageWith = (file: string): string =>
  [
    `import styles from './${file}'`,
    '',
    'export default function Page() {',
    '  return <main className={styles.root}>text</main>',
    '}',
    '',
  ].join('\n')

/**
 * An App Router app with a stylesheet of its own in a nested layout, a `.module.css` and a
 * `.module.scss`, each putting a rule in `components.consumer`. The two modules are on a route each,
 * so no bundler puts them in one file, and neither shares one with Nave's CSS.
 */
export const HOST_FILES: Readonly<Record<string, string>> = {
  'app/shop/layout.jsx':
    "import './layout.css'\n\nexport default function Layout({ children }) {\n  return <section>{children}</section>\n}\n",
  'app/shop/layout.css': `${markOf('layout')}@layer components.consumer {\n  section {\n    margin: 0;\n  }\n}\n`,
  'app/shop/css/page.jsx': pageWith('card.module.css'),
  'app/shop/css/card.module.css': cssModule('rgb(1, 2, 3)'),
  'app/shop/sass/page.jsx': pageWith('card.module.scss'),
  'app/shop/sass/card.module.scss': sassModule('rgb(1, 2, 3)'),
}

const PAGES = ['a', 'b', '404'] as const

/**
 * A page of the Pages Router app, which wears a class of a CSS Module of its own and links to the
 * other.
 */
const routedPage = (name: (typeof PAGES)[number]): string =>
  [
    "import Link from 'next/link'",
    '',
    `import styles from '../styles/${name}.module.css'`,
    '',
    'export default function Page() {',
    '  return (',
    '    <main className={styles.root}>',
    `      <h1 id="page-${name}">page</h1>`,
    '      <Link id="to-b" href="/b">b</Link>',
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n')

/**
 * A Pages Router app whose `_app` imports a component's stylesheet ahead of Nave's, with no inline
 * order statement. `/gone` answers that nothing was found.
 */
export const PAGES_ROUTER_FILES: Readonly<Record<string, string>> = {
  'pages/_app.jsx':
    "import '../styles/card.css'\nimport '../styles/globals.css'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
  'pages/gone.jsx':
    'export default function Gone() {\n  return null\n}\n\nexport function getServerSideProps() {\n  return { notFound: true }\n}\n',
  'styles/card.css': '@layer components.consumer {\n  .card {\n    color: red;\n  }\n}\n',
  'styles/globals.css': "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n",
  ...Object.fromEntries(
    PAGES.flatMap((name) => [
      [`pages/${name}.jsx`, routedPage(name)],
      [
        `styles/${name}.module.css`,
        '@layer components.consumer {\n  .root {\n    color: red;\n  }\n}\n',
      ],
    ]),
  ),
}
