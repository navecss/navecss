/**
 * AC-layer-order-default-50: what the record of the PostCSS plugin can and cannot say of an App
 * Router's stylesheets, one input at a time. Each row is an app of real files the plugin runs over,
 * then a build where no App Router route lists a stylesheet while the CSS holds atoms: the message
 * that no route registers all seven prints, or nothing does.
 */
import { describe, expect, it } from 'vitest'

import type { InputRow } from './helpers/layer-order-pages-only-rows.ts'

import { INPUT_ROWS } from './helpers/layer-order-pages-only-rows.ts'
import {
  bothOf,
  linkedLayoutBuild,
  mixedBuild,
  PRINTS,
  SILENT_UNDER_BOTH,
} from './helpers/layer-order-pages-only.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const expectedOf = ({ says }: InputRow): string[][] =>
  says === 'prints' ? PRINTS : SILENT_UNDER_BOTH

describe('AC-layer-order-default-50: what the record can say of the App Router’s stylesheets', () => {
  it.each(INPUT_ROWS)(
    'AC-layer-order-default-50: the App Router loads $name: $says under both values',
    async (row) => {
      expect(await bothOf(await mixedBuild(row))).toEqual(expectedOf(row))
    },
  )

  it('AC-layer-order-default-50: the App Router’s root layout is a symbolic link to a file that imports a layer of Nave: prints under both values', async () => {
    expect(await bothOf(await linkedLayoutBuild())).toEqual(PRINTS)
  })

  it('AC-layer-order-default-50: row s, the App Router loads no CSS: silent under both values', async () => {
    expect(await bothOf(await mixedBuild())).toEqual(SILENT_UNDER_BOTH)
  })

  it.each(INPUT_ROWS.filter(({ into, says }) => says === 'prints' && into === undefined))(
    'AC-layer-order-default-50: row s, only the Pages Router loads $name: silent under both values',
    async (row) => {
      expect(await bothOf(await mixedBuild(row, 'pages'))).toEqual(SILENT_UNDER_BOTH)
    },
  )

  it('AC-layer-order-default-50: row t, one stylesheet that registers atomic, loaded by both routers: prints under both values', async () => {
    const row = INPUT_ROWS.find(({ name }) => name.endsWith('registers atomic'))

    expect(await bothOf(await mixedBuild(row, 'both'))).toEqual(PRINTS)
  })
})
