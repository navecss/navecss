/**
 * The layer order check of `withNave()` on a page that loads the project's own token file ahead of
 * every Nave stylesheet, with the built `@navecss/tokens/no-colors` as the Nave token stylesheet.
 * Each file is a stylesheet of its own, as Next.js lists them.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'

import {
  type KeyShape,
  nextBuild,
  routeListing,
  runOrderCheck,
  SHAPES,
  SILENT,
  stopMessage,
} from './helpers/layer-order-next.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

const PACKAGES = path.resolve(import.meta.dirname, '../..')
const PROJECT = 'static/chunks/project.css'
const NO_TOKENS = 'static/chunks/no-tokens.css'
const SHEET = 'static/chunks/no-colors.css'

const readBuilt = (file: string): string => readFileSync(path.join(PACKAGES, file), 'utf8')

/**
 * Runs the check on a build whose page lists `files`, in order.
 */
async function check(shape: KeyShape, files: readonly string[]): Promise<Printed> {
  const project = await nextBuild({
    routes: [routeListing('', files)],
    shape,
    sheets: {
      [NO_TOKENS]: readBuilt('core/dist/no-tokens.css').replaceAll(/@import[^;]+;/g, ''),
      [PROJECT]: '@layer tokens.presets {\n  :root {\n    --nave-font-size-md: 37px;\n  }\n}\n',
      [SHEET]: readBuilt('tokens/dist/no-colors.css'),
    },
  })
  return runOrderCheck(project)
}

describe.each(SHAPES)(
  'AC-non-color-tokens-03: withNave() and the order of the sheet and the project’s file (%s keys)',
  (shape) => {
    it.each([
      ['with core', [PROJECT, NO_TOKENS, SHEET]],
      ['without core', [PROJECT, SHEET]],
    ])(
      'AC-non-color-tokens-03: the project’s file first, %s, stops the build',
      async (_name, files) => {
        const printed = await check(shape, files)

        expect(printed.error).toBeDefined()
        expect(stopMessage(printed)).toContain('tokens.presets')
      },
    )

    it('AC-non-color-tokens-03: the same files in the documented order print nothing', async () => {
      expect(await check(shape, [NO_TOKENS, SHEET, PROJECT])).toEqual(SILENT)
    })
  },
)
