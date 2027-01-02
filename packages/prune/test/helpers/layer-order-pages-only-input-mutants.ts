/**
 * Further scratch edits of the source, each a mistake that lets the record judge one kind of input
 * wrongly, with the inputs of `layer-order-pages-only-rows.ts` it gets wrong. Not a test file and
 * registers no tests.
 */
import type { Mutant } from './layer-order-pages-only-mutants.ts'

/**
 * A mistake in the list of extensions that bring in no CSS, with the assets it gets wrong.
 */
function assetMutant(
  name: string,
  edit: readonly [find: string, put: string],
  assets: readonly string[],
): Mutant {
  return { name, edits: { 'source-files': [edit] }, reds: assets.map((file) => `q, ${file}`) }
}

export const INPUT_MUTANTS: readonly Mutant[] = [
  {
    name: 'an @import with two candidates followed to the first one',
    edits: { 'app-router-css': [[' || others.length > 0', '']] },
    reds: ['an @import with two candidates into a parent'],
  },
  {
    name: 'every file of core taken to load Nave’s CSS',
    edits: {
      'graph-walk': [
        ['if (isStylesheetFile(resolved)) walk.graph.mayLoadNave', 'walk.graph.mayLoadNave'],
      ],
    },
    reds: ['cx and no stylesheet of core'],
  },
  assetMutant(
    'an asset’s extension read in one case only',
    ['$/iu.test', '$/u.test'],
    ['icon.PNG'],
  ),
  assetMutant('AVIF and BMP not taken for assets', ['avif|bmp|', ''], ['photo.avif', 'photo.bmp']),
  assetMutant(
    'GIF, ICO and JPEG not taken for assets',
    ['gif|ico|jpe?g|', ''],
    ['icon.gif', 'icon.ico', 'photo.jpg'],
  ),
  assetMutant('WebP not taken for an asset', ['|webp', ''], ['photo.webp']),
]
