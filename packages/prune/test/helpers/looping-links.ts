/**
 * Projects with a symbolic link that leads back to a folder it is in, or links that lead to each
 * other's folders, each one that Next.js builds alone. The pages are `/` with `flex` and `/shop` with
 * `grid`, and `/shop` shows a card with `gap` where it imports one. Not a test file and registers no
 * tests.
 */
import { rendering } from './linked-entries.ts'

/**
 * A project, its paths relative to the project directory, which is two folders below the top of the
 * workspace; `../` leads above it.
 */
export interface LoopingProject {
  /**
   * The atoms that ship.
   */
  readonly atoms: readonly string[]
  readonly files: Readonly<Record<string, string>>
  /**
   * The folders that are given `@navecss/core` and `react` in a `node_modules` of their own.
   */
  readonly installedIn?: readonly string[]
  /**
   * Whether it has a `tsconfig.json`; `'without-private'` is one that leaves out `app/_p`.
   */
  readonly isTypeScript?: boolean | 'without-private'
  /**
   * What each link leads to. Without those of `loops`, no link leads back.
   */
  readonly links: Readonly<Record<string, string>>
  readonly loops: readonly string[]
  /**
   * The packages the config has Next.js compile.
   */
  readonly transpiled?: readonly string[]
  readonly what: string
}

/**
 * A module that shows a card beside its own atom.
 */
export function withCard(atom: string, card: string): string {
  return `import { cx } from '@navecss/core/cx'\n\nimport Card from '${card}'\n\nexport default function Shown() {\n  return (\n    <main className={cx('${atom}')}>\n      <Card />\n    </main>\n  )\n}\n`
}

const SHOP = 'app/shop/page.jsx'
const PLAIN_SHOP = { [SHOP]: rendering('grid') }
const CARD = rendering('gap')

const shopWith = (card: string): Record<string, string> => ({ [SHOP]: withCard('grid', card) })

const NO_CARD = ['flex', 'grid'] as const
const ALL = ['flex', 'gap', 'grid'] as const

const IN_COMPONENTS = {
  atoms: ALL,
  files: { ...shopWith('../../components/card'), 'components/card.jsx': CARD },
}

const IN_PRIVATE = {
  atoms: ALL,
  files: { ...shopWith('../_p/card'), 'app/_p/card.jsx': CARD },
}

const KEPT = 'node_modules/.pnpm/x@1.0.0/node_modules/x'

/**
 * One link that loops.
 */
const loop = (place: string, target: string): Pick<LoopingProject, 'links' | 'loops'> => ({
  links: { [place]: target },
  loops: [place],
})

/**
 * The rows of the builds.
 */
export const LOOPING_PROJECTS = {
  a: {
    what: 'a folder of components holds a link to itself',
    ...IN_COMPONENTS,
    ...loop('components/back', 'components'),
  },
  b: {
    what: 'a folder nothing imports holds a link to itself',
    atoms: NO_CARD,
    files: { ...PLAIN_SHOP, 'misc/note.txt': '' },
    ...loop('misc/back', 'misc'),
  },
  c: {
    what: 'public/ holds a link to itself',
    atoms: NO_CARD,
    files: { ...PLAIN_SHOP, 'public/note.txt': 'x' },
    ...loop('public/back', 'public'),
  },
  d: {
    what: 'two folders of components each hold a link to the other',
    atoms: ALL,
    files: { ...shopWith('../../ui/card'), 'ui/card.jsx': CARD, 'kit/note.txt': '' },
    links: { 'ui/kit': 'kit', 'kit/ui': 'ui' },
    loops: ['kit/ui'],
  },
  e: {
    what: 'two workspace packages depend on each other',
    atoms: ALL,
    files: {
      ...shopWith('ui'),
      '../../packages/ui/package.json': JSON.stringify({
        name: 'ui',
        version: '1.0.0',
        main: 'index.jsx',
        dependencies: { '@navecss/core': '*', kit: 'workspace:*', react: '*' },
      }),
      '../../packages/ui/index.jsx': `import 'kit'\n${CARD}`,
      '../../packages/kit/package.json': JSON.stringify({
        name: 'kit',
        version: '1.0.0',
        main: 'index.js',
        dependencies: { ui: 'workspace:*' },
      }),
      '../../packages/kit/index.js': 'export const kit = 1\n',
    },
    installedIn: ['../../packages/ui'],
    links: {
      'node_modules/ui': '../../packages/ui',
      '../../packages/ui/node_modules/kit': '../../packages/kit',
      '../../packages/kit/node_modules/ui': '../../packages/ui',
    },
    loops: ['../../packages/kit/node_modules/ui'],
    transpiled: ['ui'],
  },
  f: {
    what: 'the project holds a link to itself',
    atoms: NO_CARD,
    files: PLAIN_SHOP,
    ...loop('here', '.'),
  },
  g: {
    what: 'the project holds a link to the folder above it',
    atoms: NO_CARD,
    files: PLAIN_SHOP,
    ...loop('repo', '..'),
  },
  h: {
    what: 'a private folder holds a link to itself',
    ...IN_PRIVATE,
    ...loop('app/_p/back', 'app/_p'),
    isTypeScript: true,
  },
  i: {
    what: 'two private folders each hold a link to the other',
    atoms: NO_CARD,
    files: { ...PLAIN_SHOP, 'app/_p/note.txt': '', 'app/_q/note.txt': '' },
    links: { 'app/_p/q': 'app/_q', 'app/_q/p': 'app/_p' },
    loops: ['app/_q/p'],
    isTypeScript: true,
  },
  j: {
    what: 'a package in a private folder holds a link to itself',
    atoms: NO_CARD,
    files: { ...PLAIN_SHOP, 'app/_p/node_modules/x/index.js': '' },
    ...loop('app/_p/node_modules/x/back', 'app/_p/node_modules/x'),
    isTypeScript: true,
  },
  k: {
    what: 'a private folder holds a link to a folder above, past one whose name starts with a dot',
    ...IN_PRIVATE,
    ...loop('app/_p/up', '../../..'),
    isTypeScript: 'without-private',
  },
  l: {
    what: 'a routed folder holds a link to itself, with a private name',
    atoms: NO_CARD,
    files: PLAIN_SHOP,
    ...loop('app/shop/_back', 'app/shop'),
    isTypeScript: true,
  },
  m: {
    what: 'a folder outside the project holds a link to itself',
    atoms: ALL,
    files: { ...shopWith('../../../../shared/card'), '../../shared/card.jsx': CARD },
    installedIn: ['../..'],
    ...loop('../../shared/back', '../../shared'),
  },
  n: {
    what: 'a package pnpm installed holds a link to itself',
    atoms: NO_CARD,
    files: {
      [SHOP]: `import 'x'\n${rendering('grid')}`,
      [`${KEPT}/package.json`]: '{"name":"x","version":"1.0.0","main":"index.js"}',
      [`${KEPT}/index.js`]: 'module.exports = 1\n',
    },
    links: { 'node_modules/x': KEPT, [`${KEPT}/back`]: KEPT },
    loops: [`${KEPT}/back`],
  },
  o: {
    what: 'the same as a, and a folder has a name the import could resolve to',
    ...IN_COMPONENTS,
    files: { ...IN_COMPONENTS.files, 'components/card.js/note.txt': '' },
    ...loop('components/back', 'components'),
  },
  p: {
    what: 'no link loops: a folder of components holds one to a folder with no link',
    ...IN_COMPONENTS,
    files: { ...IN_COMPONENTS.files, 'other/note.txt': '' },
    ...loop('components/side', 'other'),
  },
} as const satisfies Record<string, LoopingProject>

const LINKED_SHOP = {
  what: 'a folder app/ is linked to holds a link to itself',
  atoms: ALL,
  files: {
    'all/shop/page.jsx': withCard('grid', './card'),
    'all/shop/card.jsx': CARD,
  },
  links: { 'app/shop': 'all/shop', 'all/shop/_back': 'all/shop' },
  loops: ['all/shop/_back'],
  isTypeScript: true,
} as const

/**
 * The rows that only the messages are read of.
 */
export const DECLARED_PROJECTS = {
  'k, two folders further down': {
    ...LOOPING_PROJECTS.k,
    files: { ...LOOPING_PROJECTS.k.files, 'app/_p/x/y/note.txt': '' },
    ...loop('app/_p/x/y/up', '../../..'),
  },
  q: {
    what: 'a folder of components holds a link to itself, with a name that starts with a dot',
    ...IN_COMPONENTS,
    ...loop('components/.back', 'components'),
  },
  r: LINKED_SHOP,
  'r, also imported by its real path': {
    ...LINKED_SHOP,
    files: {
      ...LINKED_SHOP.files,
      'app/page.jsx': withCard('flex', '../all/shop/side'),
      'all/shop/side.jsx': CARD,
    },
  },
  'r, a folder of components': {
    what: 'a folder of components is reached through a link, and holds a link to itself',
    atoms: ALL,
    files: { ...shopWith('../../ui/card'), 'kit/card.jsx': CARD },
    links: { ui: 'kit', 'kit/back': 'kit' },
    loops: ['kit/back'],
  },
  t: {
    what: 'a private folder in .well-known holds a link to itself',
    atoms: NO_CARD,
    files: { 'app/.well-known/page.tsx': rendering('grid'), 'app/.well-known/_p/note.txt': '' },
    ...loop('app/.well-known/_p/back', 'app/.well-known/_p'),
    isTypeScript: true,
  },
} as const satisfies Record<string, LoopingProject>

/**
 * The same project without the links that loop.
 */
export function withoutLoops(project: LoopingProject): LoopingProject {
  const links = Object.entries(project.links).filter(([place]) => !project.loops.includes(place))
  return { ...project, links: Object.fromEntries(links), loops: [] }
}
