/**
 * The layer order check on an app whose page, layout or other entry file is a symbolic link to a
 * file. Turbopack keys an entry's stylesheets by the file the link leads to, so the check judges
 * them at each entry that shares that file and that the page shows, and prints what it prints for
 * webpack, which keys them by the link's place. A link that is no entry of the App Router changes nothing.
 */
import { describe, expect, it } from 'vitest'

import { readManifestFile } from './helpers/layer-order-manifest-files.ts'
import { SHAPES } from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { linkedPageRows, unlinkedKeyRow } from './helpers/layer-order-signs-linked.ts'
import { NO_OTHER_ENTRY_ROWS, SHARED_FILE_ROWS } from './helpers/layer-order-signs-shared.ts'
import { SHOWN_ROWS } from './helpers/layer-order-signs-shown.ts'
import {
  noLinkedEntryDifferences,
  noLinkedEntryRows,
} from './helpers/layer-order-signs-unlinked.ts'
import { signDifferences } from './helpers/layer-order-signs.ts'
import { ownManifests } from './helpers/layer-order-strict-synth-builds.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

describe('a page linked to a file outside the App Router directory', () => {
  it.each(linkedPageRows())(
    'AC-layer-order-default-28: row $name: its stylesheets are judged, and no file is named as unread',
    async (row) => {
      expect(await signDifferences([row])).toEqual({})
    },
  )

  it('AC-layer-order-default-28: control, the same manifest with no link in the App Router directory is named', async () => {
    expect(await signDifferences([unlinkedKeyRow()])).toEqual({})
  })

  it('AC-layer-order-default-28: Turbopack’s key names the file the link leads to, and webpack’s the link', async () => {
    const keys: Record<string, string[]> = {}
    for (const shape of SHAPES) {
      const project = await linkedPageRows()[0]!.make(shape)
      const file = ownManifests(project).find((name) => name.includes('/shop/'))!
      const [manifest] = Object.values(readManifestFile(file))
      keys[shape] = Object.keys(manifest!.entryCSSFiles!).filter((key) => key.includes('/shop'))
    }

    expect(keys).toEqual({
      turbopack: [expect.stringMatching(/^\[project\]\/[^/]+\/shared\/shop$/u)],
      webpack: [expect.stringMatching(/^\/.+\/app\/shop\/page$/u)],
    })
  })
})

describe('a key that stands for each entry that shares its file and that the page shows', () => {
  it.each(Object.entries(SHARED_FILE_ROWS))(
    'AC-layer-order-default-29: row %s: both key shapes print the same',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )
})

describe('a link that makes no entry Next.js does not show', () => {
  it.each(Object.entries(NO_OTHER_ENTRY_ROWS))(
    'AC-layer-order-default-30: row %s: the linked page stops as a real one does, and nothing else is listed',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )
})

describe('entries that share a file, of which the page shows some', () => {
  it.each(Object.entries(SHOWN_ROWS))(
    'AC-layer-order-default-37: row %s: only the entries Next.js shows with the page are judged or named, as with real files',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )
})

describe('a project where no entry is a link that leads to a file', () => {
  it.each(noLinkedEntryRows())(
    'AC-layer-order-default-31: row $name: the file is named as unread, as before',
    (row) => {
      expect(noLinkedEntryDifferences([row])).toEqual({})
    },
  )
})
