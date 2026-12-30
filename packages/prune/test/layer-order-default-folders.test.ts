/**
 * The layer order check on an app with a folder of its App Router directory that is a symbolic
 * link. Turbopack keys the stylesheets of a page in it by the page's real path, and webpack by its
 * path through the link. Both are judged as the page of a real folder in the link's place, and an
 * entry is named by its path through the link.
 */
import { describe, expect, it } from 'vitest'

import { readManifestFile } from './helpers/layer-order-manifest-files.ts'
import { SHAPES } from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { FOLDER_ROWS } from './helpers/layer-order-signs-folders.ts'
import {
  noLinkedEntryDifferences,
  noLinkedEntryRows,
} from './helpers/layer-order-signs-unlinked.ts'
import { signDifferences } from './helpers/layer-order-signs.ts'
import { ownManifests } from './helpers/layer-order-strict-synth-builds.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

describe('the stylesheets of the entries in a linked folder', () => {
  it.each(Object.entries(FOLDER_ROWS))(
    'AC-layer-order-default-42: row %s: judged as those of a real folder, in both key shapes',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )

  it('AC-layer-order-default-42: row j: a linked folder with a private name holds no entry', () => {
    const row = noLinkedEntryRows().find(({ links }) => 'app/_shared' in links)

    expect(noLinkedEntryDifferences([row!])).toEqual({})
  })

  it('AC-layer-order-default-42: Turbopack’s key names the real page, and webpack’s its path through the link', async () => {
    const keys: Record<string, string[]> = {}
    for (const shape of SHAPES) {
      const project = await FOLDER_ROWS.b![0]!.make(shape)
      const file = ownManifests(project).find((name) => name.includes('/shop/'))!
      const [manifest] = Object.values(readManifestFile(file))
      keys[shape] = Object.keys(manifest!.entryCSSFiles!).filter((key) => key.includes('/shop'))
    }

    expect(keys).toEqual({
      turbopack: [expect.stringMatching(/^\[project\]\/[^/]+\/shared\/shop\/page$/u)],
      webpack: [expect.stringMatching(/^\/.+\/app\/shop\/page$/u)],
    })
  })
})
