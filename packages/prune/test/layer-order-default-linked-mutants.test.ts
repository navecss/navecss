/**
 * Each rule of how the layer order check reads an entry file that is a symbolic link, taken out or
 * bent in a scratch copy of the check, and the rows of `layer-order-default-linked.test.ts` that
 * catch it. A row that no copy can red would hold nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { SignRows } from './helpers/layer-order-signs.ts'
import type { Mutations, StrictVariant } from './layer-order-strict-synth-variant.ts'

import { registerParity } from './helpers/layer-order-parity.ts'
import { FOLDER_ROWS } from './helpers/layer-order-signs-folders.ts'
import { linkedPageRows, unlinkedKeyRow } from './helpers/layer-order-signs-linked.ts'
import { NO_OTHER_ENTRY_ROWS, SHARED_FILE_ROWS } from './helpers/layer-order-signs-shared.ts'
import { SHOWN_ROWS } from './helpers/layer-order-signs-shown.ts'
import {
  noLinkedEntryDifferences,
  noLinkedEntryRows,
} from './helpers/layer-order-signs-unlinked.ts'
import { signDifferences } from './helpers/layer-order-signs.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const ENTRIES = 'entries'
const FOLDERS = 'folders'
const LISTS = 'layer-order-manifest-lists'
const MANIFESTS = 'layer-order-manifests'
const SHOWN = 'layer-order-shown'

const OWN_KEYS = 'const keys = entries.map((file) => keyPathOf(file))'
const REAL_KEY = 'keyPathOf(found.links.get(file) ?? file)'

const MUTANTS = {
  'D-any-link-name': {
    [LISTS]: [
      [
        "import { existsSync } from 'node:fs'",
        "import { existsSync, readdirSync, realpathSync } from 'node:fs'",
      ],
      [REAL_KEY, 'keyPathOf(realpathSync(file))'],
      [
        'const files = found.files.filter((file) => file.startsWith(app))',
        'const files = readdirSync(app, { encoding: "utf8", recursive: true }).map((file) => path.join(app, file))',
      ],
    ],
  },
  'D-any-outside-key': {
    [LISTS]: [['return entry === undefined ? [] : [entry]', 'return [entry ?? key]']],
  },
  'D-broken-throws': {
    [FOLDERS]: [
      ['if (real === undefined) return link', 'if (real === undefined) throw new Error(link.path)'],
    ],
  },
  'D-default-kept': {
    [LISTS]: [['shownWith(entries, `${pageDirectory}/page`, place.entries)', 'entries']],
  },
  'D-every-sharing-entry': {
    [SHOWN]: [['return shown.length > 0 ? shown : sharing', 'return sharing']],
  },
  'D-folder-keys-unmapped': {
    [LISTS]: [
      ["import { existsSync } from 'node:fs'", "import { existsSync, lstatSync } from 'node:fs'"],
      [
        REAL_KEY,
        'keyPathOf(lstatSync(file).isSymbolicLink() ? (found.links.get(file) ?? file) : file)',
      ],
    ],
  },
  'D-inside-skipped': {
    [LISTS]: [
      [
        'if (keys.every((own) => own === key)) continue',
        'if (key.startsWith(app) || keys.every((own) => own === key)) continue',
      ],
    ],
  },
  'D-link-app-only': {
    [MANIFESTS]: [
      [
        'sharedEntries(dir, appDirectory, pageExtensions)',
        "sharedEntries(dir, 'app', pageExtensions)",
      ],
    ],
  },
  'D-link-every-ext': {
    [LISTS]: [
      [
        REAL_KEY,
        "path.join(path.dirname(found.links.get(file) ?? file), path.basename(found.links.get(file) ?? file).split('.')[0]!)",
      ],
    ],
  },
  'D-link-first-only': {
    [LISTS]: [[OWN_KEYS, 'const keys = entries.slice(0, 1).map((file) => keyPathOf(file))']],
  },
  'D-link-last-only': {
    [LISTS]: [[OWN_KEYS, 'const keys = entries.slice(-1).map((file) => keyPathOf(file))']],
  },
  'D-own-any-name': {
    [LISTS]: [
      [
        OWN_KEYS,
        'const keys = [...new Set([...entries.map((file) => keyPathOf(file)), ...(key.startsWith(app) ? [key] : [])])]',
      ],
    ],
  },
  'D-own-dropped': {
    [LISTS]: [
      ['Map.groupBy(files, ', 'Map.groupBy(files.filter((file) => found.links.has(file)), '],
    ],
  },
  'D-private-link-entered': {
    [ENTRIES]: [
      [
        'isWalked(entry.name, isPrivateSkipped)',
        'isWalked(entry.name, isPrivateSkipped && !entry.isLinked)',
      ],
    ],
  },
} satisfies Record<string, Mutations>

type Mutant = keyof typeof MUTANTS

const variants = new Map<string, StrictVariant>()

beforeAll(async () => {
  for (const [name, mutations] of Object.entries(MUTANTS)) {
    variants.set(name, await loadStrictVariant(mutations))
  }
})

/**
 * The letters of the rows for which the scratch copy prints something else than they say.
 */
async function redLetters(name: Mutant, table: Record<string, SignRows>): Promise<string[]> {
  const letters: string[] = []
  for (const [letter, rows] of Object.entries(table)) {
    const red = await signDifferences(rows, variants.get(name)!.checkBuild)
    if (Object.keys(red).length > 0) letters.push(letter)
  }
  return letters
}

/**
 * The names of the rows of a project with no linked entry that a scratch copy reds.
 */
function redUnlinked(name: Mutant): string[] {
  const red = noLinkedEntryDifferences(noLinkedEntryRows(), variants.get(name)!.checkLayerOrder)
  return noLinkedEntryRows()
    .map((row) => row.name)
    .filter((row) => Object.keys(red).some((key) => key.startsWith(`${row} (`)))
}

describe('a page linked to a file outside the App Router directory', () => {
  it('AC-layer-order-default-28: D-any-outside-key, every key outside the App Router directory taken for an entry, reds the control', async () => {
    const table = { control: [unlinkedKeyRow()], linked: linkedPageRows() }

    expect(await redLetters('D-any-outside-key', table)).toEqual(['control'])
  })
})

describe('a key that stands for each entry that shares its file and that the page shows', () => {
  it.each([
    ['D-link-first-only', 'only the first entry that shares a file', ['c', 'e', 'i']],
    ['D-own-dropped', 'a file a link leads to no longer an entry itself', ['e']],
    ['D-inside-skipped', 'a link into the App Router directory not looked at', ['e']],
    ['D-link-every-ext', 'every extension dropped from a real path', ['h']],
    ['D-link-app-only', 'links looked for under app/ alone', ['i']],
  ] as const)('AC-layer-order-default-29: %s, %s, reds rows %j', async (name, _what, letters) => {
    expect(await redLetters(name, SHARED_FILE_ROWS)).toEqual(letters)
  })
})

describe('a link that makes no entry Next.js does not show', () => {
  it.each([
    ['D-any-link-name', 'a link of any name taken for an entry', ['a', 'b']],
    ['D-own-any-name', 'the file itself an entry whatever its name', ['a']],
    ['D-default-kept', 'the `default` beside the page kept', ['c']],
  ] as const)('AC-layer-order-default-30: %s, %s, reds rows %j', async (name, _what, letters) => {
    expect(await redLetters(name, NO_OTHER_ENTRY_ROWS)).toEqual(letters)
  })
})

describe('entries that share a file, of which the page shows some', () => {
  it('AC-layer-order-default-37: D-every-sharing-entry, all that share the file counted, reds rows a to f and j', async () => {
    expect(await redLetters('D-every-sharing-entry', SHOWN_ROWS)).toEqual([...'abcdefj'])
  })
})

describe('the stylesheets of the entries in a linked folder', () => {
  it.each([
    [
      'D-folder-keys-unmapped',
      'a real path looked for behind a linked file alone',
      ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'i, src'],
    ],
    ['D-link-first-only', 'only the first entry that shares a file', ['f', 'h']],
    ['D-link-last-only', 'only the last entry that shares a file', ['g', 'h']],
  ] as const)('AC-layer-order-default-42: %s, %s, reds rows %j', async (name, _what, letters) => {
    expect(await redLetters(name, FOLDER_ROWS)).toEqual(letters)
  })
})

describe('a project where no entry is a link that leads to a file', () => {
  it('AC-layer-order-default-31: D-broken-throws, a link that leads nowhere not caught, reds row a', () => {
    expect(redUnlinked('D-broken-throws')).toEqual(['a, a broken link'])
  })

  it('AC-layer-order-default-31: D-private-link-entered, a link with a private name entered, reds row d', () => {
    expect(redUnlinked('D-private-link-entered')).toEqual([
      'd, a linked folder with a private name',
    ])
  })
})
