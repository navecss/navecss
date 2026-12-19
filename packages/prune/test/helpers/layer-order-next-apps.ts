/**
 * The App Router apps the layer order check's real-build rows build, and what they read of each:
 * the fixtures of the spec's convention 3 as files, a build of one under `withNave()` (where the
 * check may stop it), and the same files built without `withNave()` and served, where Chromium's
 * computed style says what the browser sees and the check is run on that build's own `.next`.
 * Two probes tell the verdict, as in the recipe rows: `#probe-o` is `display: block` in
 * `@layer overrides` and `#probe-c` in `@layer components.consumer`, both also wearing the atom
 * `nave-hidden`. Both `block` is HOLDS, both `none` is INVERTED. Not a test file and registers no
 * tests.
 */
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'

import type { Verdict } from './layer-order-probes.ts'
import type { NextApp } from './next-app.ts'

import { computed, withPage } from './chromium.ts'
import { CX, nestedFiles, verdictOf } from './layer-order-probes.ts'
import { PACKAGE_ROOT } from './next-process.ts'

export type { Verdict } from './layer-order-probes.ts'

export const STATEMENT =
  '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;'

export const SEVEN = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

export type Fixture =
  | 'bad'
  | 'coreonly'
  | 'good'
  | 'group'
  | 'inline'
  | 'jsfirst'
  | 'nested'
  | 'other'
  | 'pagecss'
  | 'prec'
  | 'tokensfirst'

/**
 * The fixtures of AC-layer-order-guard-14, in its order.
 */
export const FIXTURES: readonly Fixture[] = [
  'bad',
  'inline',
  'prec',
  'good',
  'jsfirst',
  'tokensfirst',
  'coreonly',
  'pagecss',
  'nested',
  'other',
]

/**
 * The fixtures whose build the check stops: components registered before Nave's layers.
 */
export const INVERTED_FIXTURES: readonly Fixture[] = ['bad', 'inline', 'prec', 'group']

export const WITH_NAVE =
  "import { withNave } from '@navecss/prune'\n\nexport default withNave({})\n"

/**
 * A config with no wrapper, so the check is not in the build.
 */
export const PLAIN_CONFIG = 'export default {}\n'

/**
 * The PostCSS config of a build the check does not stop: core's own plugin, which keeps every
 * atom and leaves the layer order as it is.
 */
export const CORE_POSTCSS = "export default { plugins: { '@navecss/core/postcss': {} } }\n"

const PROBE_O = '<div id="probe-o" className={cx(\'hidden\')} />'
const PROBE_C = '<div id="probe-c" className={cx(\'hidden\')} />'
export const SETUP_CSS = "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n"
export const PROBE_CSS =
  '@layer overrides {\n  #probe-o {\n    display: block;\n  }\n}\n' +
  '@layer components.consumer {\n  #probe-c {\n    display: block;\n  }\n}\n'
const HEADER_IMPORT = "import { Header } from './header'"

export const HEADER_FILES: Record<string, string> = {
  'app/app.css': SETUP_CSS,
  'app/header.css': PROBE_CSS,
  'app/header.jsx': `import './header.css'\n${CX}\n\nexport function Header() {\n  return <header>${PROBE_O}${PROBE_C}</header>\n}\n`,
  'app/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
}

/**
 * A root layout with `imports` and `head` markup, rendering `<Header />` and the children.
 */
export function layoutOf(imports: readonly string[], head = ''): string {
  return [
    ...imports,
    '',
    'export default function RootLayout({ children }) {',
    '  return (',
    '    <html lang="en">',
    head === '' ? '' : `      <head>${head}</head>`,
    '      <body><Header />{children}</body>',
    '    </html>',
    '  )',
    '}',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n')
}

const INLINE_STYLE = `<style>{${JSON.stringify(STATEMENT)}}</style>`
const PRECEDENCE_STYLE = `<style href="nave-order" precedence="default">{${JSON.stringify(STATEMENT)}}</style>`

/**
 * A fixture's files: the probe stylesheets and the page, with a root layout of `imports` and `head`.
 */
function withLayout(imports: readonly string[], head?: string): Record<string, string> {
  return { ...HEADER_FILES, 'app/layout.jsx': layoutOf(imports, head) }
}

const AFTER_NAVE = [HEADER_IMPORT, "import './app.css'"]

const FIXTURE_FILES: Record<Fixture, () => Record<string, string>> = {
  bad: () => withLayout(AFTER_NAVE),
  coreonly: () => withLayout(["import '@navecss/core'", HEADER_IMPORT]),
  good: () => withLayout(["import './app.css'", HEADER_IMPORT]),
  group: () => ({
    'app/(shop)/app.css': SETUP_CSS,
    'app/(shop)/header.css': PROBE_CSS,
    'app/(shop)/header.jsx': HEADER_FILES['app/header.jsx']!,
    'app/(shop)/page.jsx': HEADER_FILES['app/page.jsx']!,
    'app/(shop)/layout.jsx': layoutOf(AFTER_NAVE),
  }),
  inline: () => withLayout(AFTER_NAVE, INLINE_STYLE),
  jsfirst: () =>
    withLayout(["import '@navecss/core/layers'", HEADER_IMPORT, "import '@navecss/core'"]),
  nested: () => ({ ...withLayout(["import './app.css'", HEADER_IMPORT]), ...nestedFiles() }),
  other: () => ({
    ...withLayout(["import './app.css'", HEADER_IMPORT]),
    'app/home.css': '@layer components.consumer {\n  .home {\n    color: blue;\n  }\n}\n',
    'app/other/page.jsx': 'export default function Other() {\n  return <main />\n}\n',
    'app/page.jsx':
      "import './home.css'\n\nexport default function Page() {\n  return <main />\n}\n",
  }),
  pagecss: () => ({
    ...HEADER_FILES,
    'app/header.jsx': 'export function Header() {\n  return null\n}\n',
    'app/layout.jsx': layoutOf(["import './app.css'", HEADER_IMPORT]),
    'app/page.css': PROBE_CSS,
    'app/page.jsx': `import './page.css'\n${CX}\n\nexport default function Page() {\n  return <main>${PROBE_O}${PROBE_C}</main>\n}\n`,
  }),
  prec: () => withLayout(AFTER_NAVE, PRECEDENCE_STYLE),
  tokensfirst: () =>
    withLayout(["import '@navecss/tokens/css'", HEADER_IMPORT, "import './app.css'"]),
}

/**
 * The files of a fixture, written over the app's own.
 */
export function fixtureFiles(fixture: Fixture): Record<string, string> {
  return FIXTURE_FILES[fixture]()
}

/**
 * Writes a fixture into the app: its files, and, for `group`, no layout above the group.
 */
export function writeFixture(app: NextApp, fixture: Fixture): void {
  if (fixture === 'group') {
    app.delete('app/layout.jsx')
    app.delete('app/page.jsx')
  } else if (fixture === 'tokensfirst') {
    linkTokens(app)
  }
  app.write(fixtureFiles(fixture))
}

/**
 * Links `@navecss/tokens` into the app's `node_modules`, as `app` has no dependency on it.
 */
export function linkTokens(app: NextApp): void {
  const at = path.join(app.dir, 'node_modules/@navecss/tokens')
  if (existsSync(at)) return
  mkdirSync(path.dirname(at), { recursive: true })
  symlinkSync(path.resolve(PACKAGE_ROOT, '../tokens'), at, 'dir')
}

/**
 * The route a fixture's probes are read on, and the ids of its probes.
 */
export function probesOf(fixture: Fixture): { consumer: string; overrides: string; route: string } {
  if (fixture === 'nested') {
    return { route: '/nested', overrides: '#nested-probe-o', consumer: '#nested-probe-c' }
  }
  return {
    route: fixture === 'other' ? '/other' : '/',
    overrides: '#probe-o',
    consumer: '#probe-c',
  }
}

/**
 * Whether the check printed anything: its stop message, or one of its warnings.
 */
export function hasCheckOutput(output: string): boolean {
  return /the layers on route|the layer order was not checked|the layer order could not be read/u.test(
    output,
  )
}

/**
 * The lines of a build's output that the check wrote: each begins with `withNave():` and names the
 * layer order.
 */
export function checkLines(output: string): string[] {
  return output.split('\n').filter((line) => line.includes('withNave(): the layer'))
}

/**
 * The stylesheets a served page links, in document order, as files relative to the build
 * directory (`static/chunks/a.css`).
 */
export function linkedSheets(html: string): string[] {
  const names: string[] = []
  for (const match of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/gu)) {
    const href = /href="([^"]*)"/u.exec(match[0])?.[1]
    if (!href?.startsWith('/_next/')) continue
    names.push(href.slice('/_next/'.length).split('?', 1)[0]!)
  }
  return names
}

/**
 * What a page function reads of the browser's globals, for the probes' `display`.
 */
export async function displayAt(
  origin: string,
  fixture: Fixture,
  route = probesOf(fixture).route,
): Promise<{ consumer: string; overrides: string }> {
  const probes = probesOf(fixture)
  return withPage(async (page) => {
    await page.goto(`${origin}${route}`)
    return {
      overrides: await computed(page, probes.overrides, 'display'),
      consumer: await computed(page, probes.consumer, 'display'),
    }
  })
}

/**
 * The verdict of a pair of probe values, failing with both values and `where` when it is neither.
 */
export function verdictOrThrow(
  display: { consumer: string; overrides: string },
  where: string,
): Verdict {
  const verdict = verdictOf(display)
  if (verdict === undefined) {
    throw new Error(
      `${where}: the probes are neither held nor inverted: overrides computes "${display.overrides}", consumer computes "${display.consumer}"`,
    )
  }
  return verdict
}
