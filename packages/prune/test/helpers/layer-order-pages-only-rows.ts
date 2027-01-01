/**
 * What the App Router of a mixed app can load, one input at a time, and whether the record then
 * says that it loads none of Nave's CSS. Not a test file and registers no tests.
 */
import type { Sheet } from './plugin-run.ts'

import { ATOMIC_CSS } from './project.ts'

/**
 * One input: the files it needs, the line that loads it, and what the check says of a build where
 * no App Router route lists a stylesheet. `prints`: the message that no route registers all seven.
 */
export interface InputRow {
  readonly files: Readonly<Record<string, string>>
  /**
   * The file that holds `line`; the App Router's root layout when absent.
   */
  readonly into?: string
  readonly line: string
  readonly name: string
  /**
   * Packages the app installs: each one's files, by its name.
   */
  readonly packages?: Readonly<Record<string, Readonly<Record<string, string>>>>
  readonly says: 'prints' | 'silent'
  /**
   * The stylesheet that holds the atoms; core's own `atomic.css` when absent.
   */
  readonly sheet?: Sheet
}

/**
 * A row whose input is one stylesheet of the app's own, with the files that stylesheet names.
 */
function sheetRow(
  name: string,
  says: InputRow['says'],
  css: string,
  files: Readonly<Record<string, string>> = {},
): InputRow {
  return {
    name,
    says,
    files: { 'shared/own.css': css, ...files },
    line: "import '@/shared/own.css'",
  }
}

/**
 * A row whose input is a file imported from code.
 */
function importRow(name: string, says: InputRow['says'], file: string, text = ''): InputRow {
  return { name, says, files: { [`shared/${file}`]: text }, line: `import '@/shared/${file}'` }
}

/**
 * A row whose input is a CSS Module, `own.module.css`, with the files it names.
 */
function moduleRow(
  name: string,
  says: InputRow['says'],
  sheets: Readonly<Record<string, string>>,
): InputRow {
  const files = Object.fromEntries(
    Object.entries(sheets).map(([file, css]) => [`shared/${file}`, css]),
  )
  return { name, says, files, line: "import '@/shared/own.module.css'" }
}

const QUIET = '.quiet {\n  color: red;\n}\n'

/**
 * A CSS Module that gives a value, and registers a layer of Nave's.
 */
const VALUES = '@value ink: red;\n@layer atomic {\n  .base {\n    color: ink;\n  }\n}\n'

const SEVEN = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

/**
 * The stylesheets that register one of the seven names.
 */
const REGISTERING: readonly InputRow[] = [
  ...SEVEN.map((layer, index) =>
    sheetRow(`a${index + 1}, registers ${layer}`, 'prints', `@layer ${layer};\n`),
  ),
  sheetRow('b, the nested block form', 'prints', '@layer tokens {\n  @layer defaults {}\n}\n'),
  sheetRow('c, under @media', 'prints', '@media print {\n  @layer atomic {}\n}\n'),
  sheetRow('c, under @supports', 'prints', '@supports (color: red) {\n  @layer atomic {}\n}\n'),
  sheetRow('d, two @import away', 'prints', "@import './second.css';\n", {
    'shared/second.css': "@import './third.css';\n",
    'shared/third.css': '@layer reset {}\n',
  }),
  {
    name: 'e, through composes in a CSS Module',
    says: 'prints',
    files: {
      'shared/own.module.css': ".own {\n  composes: base from './base.module.css';\n}\n",
      'shared/base.module.css': '@layer overrides {\n  .base {\n    color: red;\n  }\n}\n',
    },
    line: "import '@/shared/own.module.css'",
  },
  {
    ...sheetRow('f, from a file at the project root', 'prints', '@layer atomic {}\n'),
    into: 'instrumentation-client.ts',
  },
  sheetRow(
    'an @import into a layer of Nave',
    'prints',
    "@import './quiet.css' layer(overrides);\n",
    {
      'shared/quiet.css': QUIET,
    },
  ),
  sheetRow(
    'an @import that nests a layer of Nave',
    'prints',
    "@import './in.css' layer(tokens);\n",
    {
      'shared/in.css': '@layer presets {}\n',
    },
  ),
  sheetRow('a byte order mark ahead of a layer', 'prints', '\u{FEFF}@layer atomic {}\n'),
  sheetRow(
    'a byte order mark ahead of an @import into a layer of Nave',
    'prints',
    "\u{FEFF}@import './quiet.css' layer(overrides);\n",
    { 'shared/quiet.css': QUIET },
  ),
  sheetRow(
    'a byte order mark in a stylesheet imported into a parent',
    'prints',
    "@import './in.css' layer(tokens);\n",
    { 'shared/in.css': '\u{FEFF}@layer presets {}\n' },
  ),
]

/**
 * What loads core's own CSS, or the stylesheet that holds the atoms.
 */
const NAVES_OWN: readonly InputRow[] = [
  {
    name: 'g, a module imported later imports core',
    says: 'prints',
    files: { 'shared/late.ts': "import '@navecss/core'\n\nexport const late = 1\n" },
    line: "export const load = async (): Promise<unknown> => import('@/shared/late')",
  },
  sheetRow('h, core by @import', 'prints', "@import url('@navecss/core');\n"),
  {
    name: 'i, the stylesheet that holds the atoms',
    says: 'prints',
    files: { 'shared/atoms.css': '/* The atoms come from another PostCSS plugin. */\n' },
    line: "import '@/shared/atoms.css'",
    sheet: { css: ATOMIC_CSS, file: 'shared/atoms.css' },
  },
  {
    name: 'j, a stylesheet of a package',
    says: 'prints',
    files: {},
    line: "import 'ui/styles.css'",
    packages: {
      ui: {
        'package.json': '{ "name": "ui", "version": "1.0.0" }\n',
        'styles.css': '@layer components.nave {}\n',
      },
    },
  },
]

/**
 * What prune does not read as CSS, or cannot find.
 */
const UNREAD: readonly InputRow[] = [
  importRow('k, a Markdown file', 'prints', 'note.md', '# Note\n'),
  sheetRow('l, a stylesheet that does not parse', 'prints', '.own { color: red;\n'),
  sheetRow('m, an @import that leads nowhere', 'prints', "@import './missing.css';\n"),
  sheetRow('n, another site', 'prints', "@import url('https://x.example/a.css');\n"),
  sheetRow('n, another site, no scheme', 'prints', "@import url('//x.example/a.css');\n"),
  sheetRow('n, an absolute path', 'prints', "@import url('/a.css');\n"),
  importRow('o, a Less file', 'prints', 'theme.less', '.own { color: red; }\n'),
  importRow('a Sass file', 'prints', 'theme.scss', '.own { color: red; }\n'),
  sheetRow(
    'a composes that leads nowhere',
    'prints',
    ".a {\n  composes: b from './gone.css';\n}\n",
  ),
  moduleRow('a composes with two sources', 'prints', {
    'own.module.css': ".own {\n  composes: a from './a.module.css', b from './b.module.css';\n}\n",
    'a.module.css': '.a {\n  color: red;\n}\n',
    'b.module.css': '@layer overrides {\n  .b {\n    color: red;\n  }\n}\n',
  }),
  moduleRow('u, an @value from another file', 'prints', {
    'own.module.css': "@value ink from './values.module.css';\n.own {\n  color: ink;\n}\n",
    'values.module.css': VALUES,
  }),
  moduleRow('v, @value from a file another @value names', 'prints', {
    'own.module.css':
      "@value file: './values.module.css';\n@value (ink as dark,\n  paper) from file;\n.own {\n  color: dark;\n}\n",
    'values.module.css': VALUES,
  }),
  moduleRow('an :import() of another file', 'prints', {
    'own.module.css':
      ":import('./values.module.css') {\n  dark: ink;\n}\n.own {\n  color: dark;\n}\n",
    'values.module.css': VALUES,
  }),
  moduleRow('an @icss-import of another file', 'prints', {
    'own.module.css':
      "@icss-import './values.module.css' {\n  dark: ink;\n}\n.own {\n  color: dark;\n}\n",
    'values.module.css': VALUES,
  }),
  {
    ...sheetRow(
      'an @import with two candidates into a parent',
      'prints',
      "@import 'pick' layer(tokens);\n",
    ),
    packages: {
      pick: {
        'package.json':
          '{"name":"pick","version":"1.0.0","exports":{".":{"browser":"./layer.css","style":"./quiet.css"}}}',
        'quiet.css': QUIET,
        'layer.css': '@layer presets {}\n',
      },
    },
  },
]

/**
 * Files of the kinds that bring in no CSS, one of them with its extension in capitals.
 */
export const ASSETS = [
  'types.d.ts',
  'icon.svg',
  'icon.png',
  'data.json',
  'code.wasm',
  'addon.node',
  'icon.gif',
  'icon.ico',
  'photo.jpg',
  'photo.webp',
  'photo.avif',
  'photo.bmp',
  'icon.PNG',
]

/**
 * What registers none of the seven names.
 */
const QUIET_ROWS: readonly InputRow[] = [
  sheetRow('p, the parent tokens', 'silent', '@layer tokens;\n'),
  sheetRow('p, the parent components', 'silent', '@layer components;\n'),
  sheetRow('p, a layer of another name', 'silent', '@layer components.other {}\n'),
  sheetRow('p, the parents in the other order', 'silent', '@layer components, tokens;\n'),
  ...ASSETS.map((file) =>
    importRow(`q, ${file}`, 'silent', file, file === 'data.json' ? '{}' : ''),
  ),
  sheetRow('r, an @import of a quiet stylesheet', 'silent', "@import './quiet.css';\n", {
    'shared/quiet.css': QUIET,
  }),
  sheetRow('r, the same into a parent', 'silent', "@import './quiet.css' layer(components);\n", {
    'shared/quiet.css': QUIET,
  }),
  moduleRow('w, values of its own', 'silent', {
    'own.module.css':
      '@value ink: red;\n@value sweep: conic-gradient(in oklch from 90deg, red, blue);\n.own {\n  color: ink;\n}\n',
  }),
  moduleRow('each composes with one source, and an :export', 'silent', {
    'own.module.css':
      ":export {\n  ink: red;\n}\n.own {\n  composes: a b from './a.module.css';\n  composes: quiet from './quiet.module.css';\n}\n",
    'a.module.css': '.a {\n  color: red;\n}\n.b {\n  top: 0;\n}\n',
    'quiet.module.css': QUIET,
  }),
  {
    name: 'cx and no stylesheet of core',
    says: 'silent',
    files: {},
    into: 'app/page.tsx',
    line: "import { cx } from '@navecss/core/cx'\nexport const c = cx('flex')",
  },
]

/**
 * Every input.
 */
export const INPUT_ROWS: readonly InputRow[] = [
  ...REGISTERING,
  ...NAVES_OWN,
  ...UNREAD,
  ...QUIET_ROWS,
]
