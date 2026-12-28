/**
 * AC-layer-order-statement-04: Nave's PostCSS plugins write no order statement into a stylesheet
 * this package ships, its stylesheet and the ones its registry copies into a project, because each
 * opens with the whole order: both plugins give every one of them back byte for byte.
 */
import type { Plugin } from 'postcss'

import { navePlugin } from '@navecss/core/postcss'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { prunePlugin } from '../../prune/src/postcss.ts'
import { type LoadedRegistry, loadRegistry } from './support/registry/load.ts'
import { PACKAGE_DIR } from './support/stylesheet.ts'

const PLUGINS: readonly (readonly [string, () => Plugin])[] = [
  ['@navecss/core/postcss', () => navePlugin()],
  ['@navecss/prune/postcss', () => prunePlugin()],
]

/**
 * Every stylesheet the registry holds, by its path in the item.
 */
const stylesheetsOf = (registry: LoadedRegistry): [string, string][] =>
  registry.items
    .values()
    .flatMap((item) =>
      item.files
        .filter((file) => file.path.endsWith('.css'))
        .map((file): [string, string] => [file.path, file.content!]),
    )
    .toArray()

describe('AC-layer-order-statement-04: the stylesheets this package ships are left alone', () => {
  // Prune's plugin says once that no withNave() handed it options.
  beforeAll(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it.each(PLUGINS)(
    'AC-layer-order-statement-04: %s gives dist/styles.css and every registry stylesheet back byte for byte',
    async (_name, make) => {
      const styles = readFileSync(path.join(PACKAGE_DIR, 'dist/styles.css'), 'utf8')
      const copies = stylesheetsOf(loadRegistry())
      const isLayered = copies.some(([, css]) => css.includes('@layer'))

      expect(copies.length).toBeGreaterThan(0)
      expect(isLayered).toBe(true)
      expect(styles).toContain('@layer')
      for (const [file, css] of [['dist/styles.css', styles], ...copies] as const) {
        const result = await postcss([make()]).process(css, { from: undefined })
        expect(result.css, file).toBe(css)
      }
    },
  )
})
