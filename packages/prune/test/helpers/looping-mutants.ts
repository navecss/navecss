/**
 * Each rule for a project whose links loop, as an edit of the source that takes it out or bends it,
 * and the rows that catch it. Not a test file and registers no tests.
 */
import type { Edits } from './source-variant.ts'

import { TURBOPACK_ROWS } from './looping-rows.ts'

/**
 * A rule taken out or bent, and the rows that red.
 */
export interface Mutant {
  readonly edits: Edits
  readonly name: string
  readonly reds: readonly string[]
  readonly what: string
}

const MARK = 'if (isUnfinished(directories)) buildInfo.cacheable = false'
const REMEMBERED = 'isKeptInStore(real) && '

export const TURBOPACK_MUTANTS: readonly Mutant[] = [
  {
    name: 'D-holder-declared',
    what: 'the folder that holds the link is still declared',
    edits: { messages: [['.filter((directory) => !unlisted.has(directory))', '']] },
    reds: [
      'a',
      'a, project m',
      'f',
      'f, project g',
      'f, with a page extension of its own in the config',
      'h',
      'h, project k',
      'l',
      'o',
      'r',
      'r, also imported by its real path',
      'r, a folder of components reached through a link',
    ],
  },
  {
    name: 'D-depth-kept',
    what: '`**/*` stays above the loop',
    edits: {
      messages: [
        [
          "return alone.has(directory) ? [] : [{ path: directory, glob: '*' }]",
          'return [{ path: directory, glob }]',
        ],
      ],
    },
    reds: [
      'h',
      'h, project i',
      'h, project j',
      'h, project k',
      'h, project k with the link two folders further down',
      'l',
      'r',
      'r, also imported by its real path',
      't',
    ],
  },
  {
    name: 'D-always-star',
    what: 'no directory is declared at every depth',
    edits: { messages: [[' || !isUnfinished(directory)', '']] },
    reds: TURBOPACK_ROWS.map(({ row }) => row),
  },
  {
    name: 'D-ancestor-only',
    what: 'only a link to a folder above counts',
    edits: { 'link-loops': [['[...inside, ...linked].some(', 'inside.some(']] },
    reds: ['h, project i', 'r', 'r, also imported by its real path'],
  },
  {
    name: 'D-real-loop-only',
    what: 'a link to a folder above does not count by itself',
    edits: { 'link-loops': [['isStoppedByLinkBack: true', 'isStoppedByLinkBack: false']] },
    reds: ['h, project k', 'h, project k with the link two folders further down'],
  },
  {
    name: 'D-package-skipped',
    what: 'the search skips installed packages',
    edits: {
      'link-loops': [
        ['isSkipped: () => false', 'isSkipped: (folder) => packageFolderOf(folder) !== undefined'],
      ],
    },
    reds: ['h, project j'],
  },
  {
    name: 'D-names-left-out',
    what: 'the files an import could resolve to are not named',
    edits: { 'input-records': [['[...MODULE_EXTENSIONS].map(', '[].map(']] },
    reds: [
      'a',
      'a, project m',
      'h',
      'h, project k',
      'o',
      'r',
      'r, also imported by its real path',
      'r, a folder of components reached through a link',
    ],
  },
  {
    name: 'D-root-names-left-out',
    what: 'the files Next.js runs by their name are not named',
    edits: {
      entries: [['candidates: [...ROOT_CONVENTIONS].flatMap(', 'candidates: [].flatMap(']],
    },
    reds: ['f', 'f, project g', 'f, with a page extension of its own in the config'],
  },
  {
    name: 'D-folder-named',
    what: 'a folder is named as a file',
    edits: { messages: [['.filter((file) => canBeNamed(file))', '']] },
    reds: ['o'],
  },
  {
    name: 'D-dot-counted',
    what: 'a link whose name starts with a dot counts',
    edits: { 'link-loops': [["entries.filter(({ name }) => !name.startsWith('.'))", 'entries']] },
    reds: ['q', 't'],
  },
  {
    name: 'D-named-through-link',
    what: 'the files are named by the path through the link',
    edits: { messages: [['isLinked ? real : directory', 'directory']] },
    reds: ['r, a folder of components reached through a link'],
  },
  {
    name: 'D-last-candidates-only',
    what: 'of two paths to one folder, the files of the last are named',
    edits: { messages: [['[...known, ...candidates]', 'candidates']] },
    reds: ['r, also imported by its real path'],
  },
]

export const WEBPACK_MUTANTS: readonly Mutant[] = [
  {
    name: 'D-routers-only',
    what: 'the search reads only the folders of the routers',
    edits: {
      'stale-stylesheet-plugin': [
        [
          'some((directory) => isUnfinished(directory))',
          "some((directory) => ['app', 'pages'].some((name) => isUnfinished(`${directory}/${name}`)))",
        ],
      ],
    },
    reds: [
      'built',
      'built, project b',
      'built, project d',
      'built, project e',
      'built, project f',
      'in the store',
      'in the store, of a scope',
      'kept',
      'whole package, through a second link',
      'package skipped first',
      'link read elsewhere',
      'in the store, twice',
      'in the store, with a link',
      'kept, elsewhere',
      'next compilation',
      'one search',
      'remembered',
    ],
  },
  {
    name: 'D-marked-late',
    what: 'marked after webpack made its record',
    edits: {
      'stale-stylesheet-plugin': [
        [`declaring.add(module)\n        ${MARK}`, 'declaring.add(module)'],
        [
          'if (buildInfo.snapshot) buildInfo.naveDotNames',
          'if (isUnfinished([dir])) buildInfo.cacheable = false\n        else if (buildInfo.snapshot) buildInfo.naveDotNames',
        ],
      ],
    },
    reds: [
      'built',
      'built, project b',
      'built, project d',
      'built, project e',
      'built, project f',
      'in the store',
      'in the store, of a scope',
      'whole package, through a second link',
      'package skipped first',
      'link read elsewhere',
      'in the store, twice',
      'in the store, with a link',
      'next compilation',
      'one search',
      'remembered',
    ],
  },
  {
    name: 'D-kept-unmarked',
    what: 'not marked when taken from the cache',
    edits: {
      'stale-stylesheet-plugin': [
        ['ignoringFailure(() => watchCache(compiler, dir, isUnfinished))', 'void watchCache'],
      ],
    },
    reds: ['kept', 'kept, elsewhere'],
  },
  {
    name: 'D-never-cacheable',
    what: 'every stylesheet marked',
    edits: { 'stale-stylesheet-plugin': [[MARK, 'buildInfo.cacheable = false']] },
    reds: [
      'whole package',
      'in the store, with a link',
      'link above, past a dot name',
      'no loop',
      'next compilation',
      'one search',
      'remembered',
    ],
  },
  {
    name: 'D-one-search',
    what: "one search for the plugin's life",
    edits: {
      'stale-stylesheet-plugin': [['() => {\n          search = loopSearch()', '() => {']],
    },
    reds: ['in the store, with a link', 'next compilation', 'remembered'],
  },
  {
    name: 'D-search-each-time',
    what: 'one search for each stylesheet',
    edits: {
      'stale-stylesheet-plugin': [['=> search(directories)', '=> loopSearch()(directories)']],
    },
    reds: ['one search'],
  },
  {
    name: 'D-last-modules',
    what: 'a folder skipped by the last `node_modules/` in its path',
    edits: {
      'package-folders': [['segments.indexOf(MODULES) + 1', 'segments.lastIndexOf(MODULES) + 1']],
    },
    reds: [
      'in the store',
      'in the store, of a scope',
      'in the store, twice',
      'in the store, with a link',
      'remembered',
    ],
  },
  {
    name: 'D-package-read',
    what: 'the search enters a package webpack takes whole',
    edits: {
      'link-loops': [
        ['isSkipped: (folder) => packageFolderOf(folder) !== undefined', 'isSkipped: () => false'],
      ],
    },
    reds: ['whole package'],
  },
  {
    name: 'D-nothing-remembered',
    what: 'no folder is remembered',
    edits: { 'link-loops': [['linkless.add(real)', 'void linkless']] },
    reds: ['remembered'],
  },
  {
    name: 'D-project-remembered',
    what: "the project's folders are remembered too",
    edits: { 'link-loops': [[REMEMBERED, '']] },
    reds: ['in the store, with a link', 'next compilation', 'remembered'],
  },
  {
    name: 'D-real-path-asked',
    what: 'the package test asked of the real path',
    edits: { 'link-loops': [['reader.isSkipped(readAt)', 'reader.isSkipped(real)']] },
    reds: ['whole package, through a second link', 'package skipped first'],
  },
  {
    name: 'D-real-path-kept',
    what: 'finished answers kept by real path',
    edits: {
      'link-loops': [
        ['known.get(readAt)', 'known.get(real)'],
        ['known.set(readAt, isStopped)', 'known.set(real, isStopped)'],
      ],
    },
    reds: ['package skipped first', 'link read elsewhere'],
  },
  {
    name: 'D-followed-to-the-end',
    what: 'webpack follows a link to its real folder',
    edits: { 'link-loops': [['follow: toWrittenPath', 'follow: toRealFolder']] },
    reds: ['whole package, through a second link', 'package skipped first', 'link read elsewhere'],
  },
  {
    name: 'D-read-beside-the-link',
    what: 'a link is read where it leads from its own folder',
    edits: { 'link-loops': [['{ readAt: next, real }', '{ readAt: next, real: link.real }']] },
    reds: ['link read elsewhere'],
  },
  {
    name: 'D-dead-link-left-out',
    what: 'a link that leads nowhere from its own folder is not followed',
    edits: {
      'link-loops': [
        [
          'const real = realPathOf(next)',
          'const real = link.isDirectory ? realPathOf(next) : undefined',
        ],
      ],
    },
    reds: ['link read elsewhere'],
  },
  {
    name: 'D-linked-remembered',
    what: 'a folder in the store that holds a link is remembered',
    edits: { 'link-loops': [['entries.every(({ isSymlink }) => !isSymlink)', 'true']] },
    reds: ['in the store, twice', 'in the store, with a link'],
  },
  {
    name: 'D-remembered-unread',
    what: 'a folder in the store is remembered whatever the folders in it hold',
    edits: { 'link-loops': [[' && inside.every((folder) => linkless.has(folder.real))', '']] },
    reds: ['in the store, twice', 'in the store, with a link'],
  },
  {
    name: 'D-stops-above',
    what: 'webpack stops at a link to a folder above',
    edits: { 'link-loops': [['isStoppedByLinkBack: false', 'isStoppedByLinkBack: true']] },
    reds: ['link above, past a dot name'],
  },
  {
    name: 'D-kept-project-only',
    what: 'a kept stylesheet is checked for the project directory only',
    edits: {
      'stale-stylesheet-plugin': [
        [
          'directories.has(dir) && isUnfinished(directories)',
          'directories.has(dir) && isUnfinished([dir])',
        ],
      ],
    },
    reds: ['kept, elsewhere'],
  },
]
