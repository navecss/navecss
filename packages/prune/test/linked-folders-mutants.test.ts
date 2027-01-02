/**
 * Each rule of how a linked folder is read, recorded and declared, taken out or bent in a scratch
 * copy of the source, and the rows of the linked folder tests that catch it. A row that no copy can
 * red would hold nothing.
 */
import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'

import type { Declared } from './helpers/linked-folders-messages.ts'
import type { Everything } from './helpers/linked-folders-unchanged.ts'
import type { Edits, SourceVariant } from './helpers/source-variant.ts'

import { missedChanges } from './helpers/linked-folders-changes.ts'
import { foundPage, LOOP_ROWS, walkedEntries } from './helpers/linked-folders-loops.ts'
import {
  CODE,
  declaredBy,
  declaredProject,
  FOLDERS,
  LINKED_SRC,
  NESTED_LINKS,
  OTHER_FOLDERS,
  throughLinks,
} from './helpers/linked-folders-messages.ts'
import { IMPORT_ROWS, TWIN_ROWS } from './helpers/linked-folders-rows.ts'
import { SHELL_LINKS, shellFiles } from './helpers/linked-folders-shell.ts'
import { everythingOf, UNCHANGED_ROWS, withoutAllowed } from './helpers/linked-folders-unchanged.ts'
import { folderReading, linkedProject, twinProject } from './helpers/linked-folders.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadSourceVariant, removeSourceVariants } from './helpers/source-variant.ts'

registerIsolation()

afterAll(removeSourceVariants)

/**
 * How long a search that does not end is left to run: the source's own ends in well under a second.
 */
const ENDLESS_MS = 10_000

const DIRECTORY_TEST = 'isDirectory: statSync(real).isDirectory()'
const FILES_MAPPED = 'Array.from(input.files, (file) => realPlaceIn(linkedFolders, file))'
const FOLDER_MAPPED = 'const place = realPlaceIn(linkedFolders, directory)'
const PAGE_SEARCH = 'return hasRoutedFile(dir, path.join(dir, appDirectoryOf(dir)), names)'

const MUTANTS = {
  'D-declared-through-link': {
    messages: [
      [FILES_MAPPED, 'input.files'],
      [FOLDER_MAPPED, 'const place = directory'],
    ],
  },
  'D-directories-mapped-only': { messages: [[FILES_MAPPED, 'input.files']] },
  'D-entry-twice': {
    graph: [
      [
        'for (const file of fileOf.values()) enqueue(walk, file, true)',
        'for (const file of fileOf.values()) walk.queue.push({ file, isInMode: true })',
      ],
    ],
  },
  'D-files-mapped-only': { messages: [[FOLDER_MAPPED, 'const place = directory']] },
  'D-folder-not-entered': { folders: [[DIRECTORY_TEST, 'isDirectory: false']] },
  'D-link-folder-only': {
    'resolution-inputs': [
      ['return isSourceFile(file) || isMarkdownFile(file) ? file : entry', 'return entry'],
    ],
  },
  'D-link-unrecorded': { 'resolution-inputs': [['  inputs.links.add(entry)\n', '']] },
  'D-listing-unrecorded': {
    entries: [['    directories.push({', '    if (!folder.isLinked) directories.push({']],
  },
  'D-mapped-twice': {
    messages: [['const key = `${place} ${glob}`', 'const key = `${directory} ${glob}`']],
  },
  'D-outermost-link-mapped': {
    folders: [
      ['for (let folder = place;', 'let mapped = place\n  for (let folder = place;'],
      [
        'if (real !== undefined) return path.join(real, path.relative(folder, place))\n  }\n  return place',
        'if (real !== undefined) mapped = path.join(real, path.relative(folder, place))\n  }\n  return mapped',
      ],
    ],
  },
  'D-name-makes-file': {
    folders: [[DIRECTORY_TEST, `${DIRECTORY_TEST} && !link.name.startsWith('page.')`]],
  },
  'D-nested-not-entered': {
    folders: [['entry.isSymbolicLink() ?', 'entry.isSymbolicLink() && !folder.isLinked ?']],
  },
  'D-no-loop-guard': {
    entries: [['folders.filter(({ real }) => !folder.above.includes(real))', 'folders']],
  },
  'D-one-hop': {
    folders: [
      ['import { readdirSync,', 'import { readdirSync, readlinkSync,'],
      [
        'const real = realPathOf(link.path)\n  if (real === undefined) return link',
        'const real = path.resolve(path.dirname(link.path), readlinkSync(link.path))\n  if (realPathOf(real) === undefined) return link',
      ],
    ],
  },
  'D-outside-project-refused': {
    entries: [
      [
        '!folder.above.includes(real))',
        '!folder.above.includes(real) && real.startsWith(path.dirname(root.real).replace(/[/]src$/u, "")))',
      ],
    ],
  },
  'D-project-link-counted': { folders: [[' && real !== inProject', '']] },
  'D-real-folder-only': {
    'linked-resolver': [['[importer, ...links].map(', '[importer].map(']],
  },
  'D-root-folder-unmapped': {
    entries: [['linkedFolders: linksOf([base]),', 'linkedFolders: new Map(),']],
  },
  'D-root-link-unfollowed': {
    folders: [['isLinked: real !== place && real !== inProject', 'isLinked: false']],
  },
  'D-search-unguarded': {
    'app-router-pages': [
      [
        "import path from 'node:path'",
        "import { readdirSync } from 'node:fs'\nimport path from 'node:path'",
      ],
      [
        PAGE_SEARCH,
        'void hasRoutedFile\n  return readdirSync(path.join(dir, appDirectoryOf(dir)), { recursive: true, withFileTypes: true }).some((entry) => names.has(entry.name))',
      ],
    ],
  },
  'D-seen-anywhere': {
    entries: [
      [
        'const folder = queue.pop()!\n',
        'const folder = queue.pop()!\n    if (walked.some(({ real }) => real === folder.real)) continue\n',
      ],
    ],
  },
  'D-target-name-judged': {
    entries: [['isEntered(entry.name)', 'isEntered(path.basename(entry.real))']],
  },
} satisfies Record<string, Edits>

type Mutant = keyof typeof MUTANTS

const variants = new Map<Mutant, Promise<SourceVariant>>()

/**
 * The scratch copy, written once.
 */
function variantOf(name: Mutant): Promise<SourceVariant> {
  const variant = variants.get(name) ?? loadSourceVariant(MUTANTS[name])
  variants.set(name, variant)
  return variant
}

/**
 * The letters of the rows for which `isRed` holds, in order.
 */
async function redLetters<Row>(
  table: Readonly<Record<string, Row>>,
  isRed: (row: Row, letter: string) => Promise<boolean>,
): Promise<string> {
  const letters: string[] = []
  for (const [letter, row] of Object.entries(table)) {
    if (await isRed(row, letter)) letters.push(letter)
  }
  return letters.join('')
}

/**
 * Whether the two values differ, by the comparison the rows make.
 */
function isDifferent(actual: unknown, wanted: unknown): boolean {
  try {
    expect(actual).toEqual(wanted)
    return false
  } catch {
    return true
  }
}

describe('what a linked folder is read as', () => {
  it.each([
    ['D-target-name-judged', 'the name of the folder judged, not that of the link', 'ghi'],
    ['D-seen-anywhere', 'a folder read once refused', 'fg'],
    ['D-nested-not-entered', 'a link in a linked folder not entered', 'c'],
    ['D-outside-project-refused', 'a folder outside the project refused', 'b'],
    ['D-name-makes-file', 'a link with the name of a page taken for a file', 'p'],
  ] as const)('AC-layer-order-default-39: %s, %s, reds rows %s', async (name, _what, letters) => {
    const variant = await variantOf(name)

    expect(
      await redLetters(TWIN_ROWS, async (row) =>
        isDifferent(
          await folderReading(linkedProject(row), row.options, variant),
          await folderReading(twinProject(row), row.options),
        ),
      ),
    ).toBe(letters)
  })
})

describe('a link that leads back', () => {
  it('AC-layer-order-default-40: D-no-loop-guard, such a link followed, reds every row', async () => {
    const { directory } = await variantOf('D-no-loop-guard')

    expect(
      await redLetters(LOOP_ROWS, (row) =>
        Promise.resolve(isDifferent(walkedEntries(row, directory, ENDLESS_MS), row.entries)),
      ),
    ).toBe('abcde')
  })

  it('AC-layer-order-default-40: D-search-unguarded, the search for a page with a walk of its own, reds row b', async () => {
    const { directory } = await variantOf('D-search-unguarded')

    expect(foundPage(LOOP_ROWS.b!, directory, ENDLESS_MS)).toBe(`killed after ${ENDLESS_MS} ms`)
  })
})

describe('what the code in a linked folder imports', () => {
  it.each([
    ['D-link-folder-only', 'a page read at its place through the link', 'acdf'],
    ['D-one-hop', 'one link of a chain followed', 'a'],
    ['D-real-folder-only', 'the folder of the link not asked', 'bc'],
    ['D-entry-twice', 'a page read once for each link', 'd'],
    ['D-root-link-unfollowed', 'a root folder that is a link not followed', 'f'],
  ] as const)('AC-layer-order-default-41: %s, %s, reds rows %s', async (name, _what, letters) => {
    const variant = await variantOf(name)

    expect(
      await redLetters(IMPORT_ROWS, async (rows) => {
        const read = rows.map((row) => folderReading(linkedProject(row), row.options, variant))
        const found = await Promise.all(read)
        return isDifferent(
          found.map(({ atoms, problems }) => ({ atoms, problems })),
          rows.map((row) => row.found),
        )
      }),
    ).toBe(letters)
  })
})

describe('what is recorded of a linked folder', () => {
  it.each([
    [
      'D-listing-unrecorded',
      'the list of its entries not recorded',
      [
        'a page added in the folder of app/',
        'a page removed from the folder of app/',
        'a page added in the folder of pages/',
        'a page removed from the folder of pages/',
      ],
    ],
    [
      'D-link-unrecorded',
      'the place of an entry not recorded',
      [
        'the link in app/ moved to a folder with the same files and text',
        'the link in pages/ moved to a folder with the same files and text',
      ],
    ],
  ] as const)('AC-layer-order-default-43: %s, %s, reds %j', async (name, _what, changes) => {
    expect(await missedChanges(await variantOf(name))).toEqual(changes)
  })
})

/**
 * What the messages of a run miss: a path through no link, each file and folder once.
 */
function faultsOf({ directories, files }: Declared, isTurbopack: boolean): string[] {
  const faults: Readonly<Record<string, boolean>> = {
    'through a link': throughLinks({ directories, files }).length > 0,
    files: isTurbopack && CODE.some((file) => !files.includes(file)),
    folders: FOLDERS.some((folder) => !directories.includes(folder)),
    twice: new Set(directories).size < directories.length || new Set(files).size < files.length,
  }
  return Object.keys(faults).filter((fault) => faults[fault])
}

describe('what is declared of a linked folder', () => {
  it.each([
    [
      'D-declared-through-link',
      'both by the path through the link',
      ['through a link', 'folders'],
      ['through a link', 'folders'],
    ],
    [
      'D-files-mapped-only',
      'its folders by the path through the link',
      ['through a link', 'folders'],
      ['through a link', 'folders'],
    ],
    ['D-directories-mapped-only', 'its files by the path through the link', ['through a link'], []],
    ['D-mapped-twice', 'a folder found twice declared twice', ['twice'], ['twice']],
  ] as const)(
    'AC-layer-order-default-44: %s, %s: to Turbopack %j, to webpack %j',
    async (name, _what, turbopack, webpack) => {
      const { prunePlugin } = await variantOf(name)

      const toTurbopack = await declaredBy(declaredProject(), 'turbopack', prunePlugin)
      const toWebpack = await declaredBy(declaredProject(), 'webpack', prunePlugin)

      expect(faultsOf(toTurbopack, true)).toEqual(turbopack)
      expect(faultsOf(toWebpack, false)).toEqual(webpack)
    },
  )
})

describe('what is declared under a linked `src/` and under a link inside a link', () => {
  it.each([
    ['D-root-folder-unmapped', 'a linked `src/` not mapped to its real path', LINKED_SRC],
    ['D-outermost-link-mapped', 'the outer of two links mapped, not the nearest', NESTED_LINKS],
  ] as const)(
    'AC-layer-order-default-44: %s, %s, declares a path through a link to both bundlers',
    async (name, _what, shape) => {
      const { prunePlugin } = await variantOf(name)

      for (const bundler of ['turbopack', 'webpack'] as const) {
        const project = linkedProject(shape)
        const declared = await declaredBy(project, bundler, prunePlugin, OTHER_FOLDERS)

        expect(throughLinks(declared, Object.keys(shape.links))).not.toEqual([])
      }
    },
  )
})

describe('a project with no linked folder', () => {
  it('AC-layer-order-default-45: D-project-link-counted, a link to the whole project counted, reds row b', async () => {
    const before = JSON.parse(
      readFileSync(new URL('fixtures/no-linked-folder.json', import.meta.url), 'utf8'),
    ) as Readonly<Record<string, Everything>>
    const variant = await variantOf('D-project-link-counted')

    expect(
      await redLetters(UNCHANGED_ROWS, async (row, letter) =>
        isDifferent(
          withoutAllowed(await everythingOf(row, variant, variant.prunePlugin), before[letter]!),
          before[letter],
        ),
      ),
    ).toBe('b')
  })
})

describe('the page shell in a linked folder', () => {
  it('AC-layer-order-default-38: D-folder-not-entered, a linked folder not entered, loses both atoms of its skip link', async () => {
    const shell = { files: shellFiles(), links: SHELL_LINKS }
    const read = await folderReading(linkedProject(shell))
    const variant = await variantOf('D-folder-not-entered')
    const unread = await folderReading(linkedProject(shell), {}, variant)

    expect(read.atoms).toEqual(['flex', 'srOnly', 'srOnlyFocusable'])
    expect(unread.atoms).toEqual([])
  })
})
