/**
 * Each rule of what the wrapper does for webpack with a project whose links loop, as an edit of the
 * source that takes it out or bends it, and the rows that catch it. Not a test file and registers no
 * tests.
 */
import type { Mutant } from './looping-mutants.ts'

const MARK = 'if (isUnfinished(directories)) buildInfo.cacheable = false'
const REMEMBERED = 'isKeptInStore(real) && '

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
      'declared through a link',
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
      'declared through a link',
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
      'declared through a link',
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
    reds: ['whole package', 'declared through a link'],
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
    reds: [
      'whole package, through a second link',
      'declared through a link',
      'package skipped first',
    ],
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
    reds: [
      'whole package, through a second link',
      'declared through a link',
      'package skipped first',
      'link read elsewhere',
    ],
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
  {
    name: 'D-declared-by-real-path',
    what: 'a declared directory read at its real path',
    edits: {
      'link-loops': [
        [
          'readAt: directory, real: realPathOf',
          'readAt: realPathOf(directory) ?? directory, real: realPathOf',
        ],
      ],
    },
    reds: ['declared through a link'],
  },
]
