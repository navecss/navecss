/**
 * The projects with a linked folder, by row: what a folder reached through a link holds, and what
 * the code in it imports. Not a test file and registers no tests.
 */
import { expect } from 'vitest'

import type { FolderProject, FolderReading } from './linked-folders.ts'

import { rendering, unreadable } from './linked-entries.ts'

const LAYOUT = { 'app/layout.jsx': rendering('flex') }

/**
 * A project whose reading is that of its twin.
 */
export interface TwinRow extends FolderProject {
  /**
   * The atoms both ship, so a row where neither reads a folder says so.
   */
  readonly atoms: readonly string[]
  readonly what: string
}

/**
 * What a linked folder is, by row.
 */
export const TWIN_ROWS: Readonly<Record<string, TwinRow>> = {
  a: {
    what: 'a folder in the project outside app/',
    files: {
      ...LAYOUT,
      'shared/shop/page.jsx': rendering('grid'),
      'shared/shop/in/page.jsx': rendering('gap'),
    },
    links: { 'app/shop': 'shared/shop' },
    atoms: ['flex', 'gap', 'grid'],
  },
  b: {
    what: 'a folder above the project',
    name: 'apps/web',
    files: { ...LAYOUT, '../../shared/shop/page.jsx': rendering('grid') },
    links: { 'app/shop': '../../shared/shop' },
    atoms: ['flex', 'grid'],
  },
  c: {
    what: 'a linked folder inside a linked folder',
    files: {
      ...LAYOUT,
      'shared/shop/page.jsx': rendering('grid'),
      'other/page.jsx': rendering('gap'),
    },
    links: { 'shared/shop/in': 'other', 'app/shop': 'shared/shop' },
    atoms: ['flex', 'gap', 'grid'],
  },
  d: {
    what: 'a link to a link to a folder',
    files: { ...LAYOUT, 'shared/shop/page.jsx': rendering('grid') },
    links: { middle: 'shared/shop', 'app/shop': 'middle' },
    atoms: ['flex', 'grid'],
  },
  e: {
    what: 'links named as a group, a slot and a dynamic segment',
    files: {
      ...LAYOUT,
      'group/x/page.jsx': rendering('grid'),
      'slot/page.jsx': rendering('gap'),
      'id/page.jsx': rendering('block'),
    },
    links: { 'app/(group)': 'group', 'app/@slot': 'slot', 'app/[id]': 'id' },
    atoms: ['block', 'flex', 'gap', 'grid'],
  },
  f: {
    what: 'two links to one folder',
    files: { ...LAYOUT, 'shared/shop/page.jsx': rendering('grid') },
    links: { 'app/a': 'shared/shop', 'app/b': 'shared/shop' },
    atoms: ['flex', 'grid'],
  },
  g: {
    what: 'links to another folder of app/ and to a private one',
    files: {
      ...LAYOUT,
      'app/real/page.jsx': rendering('grid'),
      'app/_x/page.jsx': rendering('gap'),
    },
    links: { 'app/one': 'app/real', 'app/two': 'app/_x' },
    atoms: ['flex', 'gap', 'grid'],
  },
  h: {
    what: 'a link with a private name, to a folder without one',
    files: { ...LAYOUT, 'shown/page.jsx': rendering('grid') },
    links: { 'app/_p': 'shown' },
    atoms: ['flex'],
  },
  i: {
    what: 'a link without a private name, to a folder with one',
    files: { ...LAYOUT, '_p/page.jsx': rendering('grid') },
    links: { 'app/shown': '_p' },
    atoms: ['flex', 'grid'],
  },
  j: {
    what: 'links named with a dot first and `node_modules`',
    files: { ...LAYOUT, 'one/page.jsx': rendering('grid'), 'two/page.jsx': rendering('gap') },
    links: { 'app/.d': 'one', 'app/node_modules': 'two' },
    atoms: ['flex', 'gap', 'grid'],
  },
  k: {
    what: 'folders of pages/, where a private name is read',
    files: { 'shared/shop/index.jsx': rendering('grid'), 'x/a.jsx': rendering('gap') },
    links: { 'pages/shop': 'shared/shop', 'pages/_x': 'x' },
    atoms: ['gap', 'grid'],
  },
  l: {
    what: 'folders of src/app/ and src/pages/',
    files: { 'one/page.jsx': rendering('grid'), 'two/index.jsx': rendering('gap') },
    links: { 'src/app/shop': 'one', 'src/pages/shop': 'two' },
    atoms: ['gap', 'grid'],
  },
  n: {
    what: 'a link that leads nowhere',
    files: { ...LAYOUT, 'app/page.jsx': rendering('grid') },
    links: { 'app/shop': 'nowhere' },
    atoms: ['flex', 'grid'],
  },
  o: {
    what: 'a folder that holds an MDX page',
    files: { ...LAYOUT, 'shared/shop/page.mdx': '# Shop\n' },
    links: { 'app/shop': 'shared/shop' },
    options: { pageExtensions: ['jsx', 'mdx'] },
    atoms: ['flex'],
  },
  p: {
    what: 'a link with the name of a page',
    files: {
      ...LAYOUT,
      'shared/folder/index.jsx': rendering('grid'),
      'shared/folder/deep/page.jsx': rendering('gap'),
    },
    links: { 'app/linked/page.jsx': 'shared/folder' },
    atoms: ['flex', 'gap'],
  },
}

/**
 * Row m: a linked folder holding a link to a file, which imports a module beside its real target.
 */
export const LINKED_FILE_ROW: FolderProject = {
  files: {
    ...LAYOUT,
    'real/shown.jsx': rendering('grid', "import './part'"),
    'real/part.jsx': rendering('gap'),
    'shared/shop/note.txt': '',
  },
  links: { 'shared/shop/page.jsx': 'real/shown.jsx', 'app/shop': 'shared/shop' },
}

/**
 * A project and what reading it finds, but for the entries.
 */
export interface ImportRow extends FolderProject {
  readonly found: Omit<FolderReading, 'entries'>
  readonly what: string
}

const ships = (...atoms: readonly string[]): ImportRow['found'] => ({ atoms, problems: [] })

const IMPORTING = rendering('grid', "import '../lib/part'")

/**
 * What the code in a linked folder imports, by row.
 */
export const IMPORT_ROWS: Readonly<Record<string, readonly ImportRow[]>> = {
  a: [
    {
      what: 'a module beside the real folder only',
      files: {
        ...LAYOUT,
        'shared/shop/page.jsx': IMPORTING,
        'shared/lib/part.jsx': rendering('gap'),
      },
      links: { 'app/shop': 'shared/shop' },
      found: ships('flex', 'gap', 'grid'),
    },
    {
      what: 'the same through a link to a link that has no such module beside it',
      files: {
        ...LAYOUT,
        'shared/shop/page.jsx': IMPORTING,
        'shared/lib/part.jsx': rendering('gap'),
      },
      links: { 'middle/shop': 'shared/shop', 'app/shop': 'middle/shop' },
      found: ships('flex', 'gap', 'grid'),
    },
  ],
  b: [
    {
      what: 'a module beside the link only',
      files: {
        ...LAYOUT,
        'shared/shop/page.jsx': IMPORTING,
        'app/lib/part.jsx': rendering('block'),
      },
      links: { 'app/shop': 'shared/shop' },
      found: ships('block', 'flex', 'grid'),
    },
  ],
  c: [
    {
      what: 'a module beside each',
      files: {
        ...LAYOUT,
        'shared/shop/page.jsx': IMPORTING,
        'shared/lib/part.jsx': rendering('gap'),
        'app/lib/part.jsx': rendering('block'),
      },
      links: { 'app/shop': 'shared/shop' },
      found: ships('block', 'flex', 'gap', 'grid'),
    },
  ],
  d: [
    {
      what: 'two links to one folder whose page has a call the build cannot read',
      files: { ...LAYOUT, 'shared/shop/page.jsx': unreadable() },
      links: { 'app/one': 'shared/shop', 'app/two': 'shared/shop' },
      found: {
        atoms: ['flex'],
        problems: [expect.stringMatching(/^shared\/shop\/page\.jsx \| /u) as string],
      },
    },
  ],
  f: (
    [
      ['app', 'z/page.jsx', '../../lib/part'],
      ['src/app', 'z/page.jsx', '../../lib/part'],
      ['pages', 'z.jsx', '../lib/part'],
      ['src/pages', 'z.jsx', '../lib/part'],
      ['src', 'app/z/page.jsx', '../../../lib/part'],
      ['src', 'proxy.js', '../lib/part'],
    ] as const
  ).map(([root, file, part]): ImportRow => ({
    what: `${root} itself a link, with ${file} in it`,
    files: {
      [`web/deep/${file}`]: rendering('grid', `import '${part}'`),
      'web/lib/part.jsx': rendering('gap'),
    },
    links: { [root]: 'web/deep' },
    found: ships('gap', 'grid'),
  })),
}

/**
 * Row e: a folder of a package, whose page has a call the build cannot read.
 */
export const PACKAGE_ROW: FolderProject = {
  files: {
    ...LAYOUT,
    'node_modules/acme/package.json': JSON.stringify({
      name: 'acme',
      version: '1.0.0',
      type: 'module',
      dependencies: { '@navecss/core': '*' },
    }),
    'node_modules/acme/shop/page.js': unreadable(),
  },
  links: { 'app/shop': 'node_modules/acme/shop' },
}
