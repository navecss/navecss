/**
 * Each rule of what the layer order check says when it reads nothing from a page, taken out or bent
 * in a scratch copy of the check, and the rows of `layer-order-default-signs.test.ts` that catch it.
 * A row that no copy can red would hold nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { SignRows } from './helpers/layer-order-signs.ts'
import type { Mutations, StrictVariant } from './layer-order-strict-synth-variant.ts'

import { registerParity } from './helpers/layer-order-parity.ts'
import { noPageManifestRows } from './helpers/layer-order-signs-copies.ts'
import { handlerOnlyRows, pageFileRows, routelessRows } from './helpers/layer-order-signs-rows.ts'
import { APP_DIRECTORIES, emptyRows, shapeRows } from './helpers/layer-order-signs-shapes.ts'
import { signDifferences } from './helpers/layer-order-signs.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const HOOK = 'hook'
const LISTS = 'layer-order-manifest-lists'
const MANIFESTS = 'layer-order-manifests'
const ORDER = 'layer-order'

const MUTANTS = {
  'D-any-manifest': {
    [MANIFESTS]: [
      [
        'return path.basename(file) === `page${MANIFEST_SUFFIX}`',
        'return file.endsWith(MANIFEST_SUFFIX)',
      ],
    ],
  },
  'D-app-only': {
    [LISTS]: [["    ? 'app'\n    : 'src/app'", "    ? 'app'\n    : 'app'"]],
  },
  'D-atoms': {
    [HOOK]: [
      [
        'if (!isWritten && hasAppRouterPage(dir, pageExtensions)) return',
        'const hasAtoms = hasAtomRules(builtStylesheets(dir, distDir))\n  if (!isWritten && hasAppRouterPage(dir, pageExtensions) && hasAtoms) return',
      ],
    ],
  },
  'D-no-none': {
    [HOOK]: [['warnings: [nextNoManifest(version)]', 'warnings: []']],
  },
  'D-routeless-warnless': {
    [MANIFESTS]: [['if (routes.length === 0 && ', 'if (manifestsIn(file) === undefined && ']],
  },
  'D-shape-beside': {
    [ORDER]: [
      [
        'const routes = judgedRoutes(reading.routes)',
        "const routes = judgedRoutes(reading.routes).filter(({ chain }) => {\n    const [holder = '', slot] = chain.at(-1)!.entry.split('/@')\n    const page = holder.replace(/^(?:src\\/)?app/, 'server/app') + '/page_client-reference-manifest.js'\n    return slot === undefined || !unread.includes(page)\n  })",
      ],
    ],
  },
  'D-shape-empty': {
    [LISTS]: [
      ['return isListing && listed.size === 0 ?', 'return !isListing || listed.size === 0 ?'],
    ],
  },
  'D-shape-silent': {
    [LISTS]: [
      ['if (!isListed(byKey)) return undefined', 'if (!isListed(byKey)) return new Map()'],
      [
        'return isListing && listed.size === 0 ? undefined : listed',
        'void isListing\n  return listed',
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
}, 60_000)

/**
 * The names of the rows the scratch copy prints something else for than they say.
 */
async function redRows(name: Mutant, rows: SignRows): Promise<string[]> {
  const red = await signDifferences(rows, variants.get(name)!.checkBuild)
  return rows
    .map((row) => row.name)
    .filter((row) => Object.keys(red).some((key) => key.startsWith(`${row} (`)))
}

const namesOf = (rows: SignRows): string[] => rows.map((row) => row.name)

/**
 * The letters of the rows a scratch copy reds, in a table keyed by letter.
 */
async function redLetters(name: Mutant, table: Record<string, SignRows>): Promise<string[]> {
  const letters: string[] = []
  for (const [letter, rows] of Object.entries(table)) {
    const red = await redRows(name, rows)
    if (red.length > 0) letters.push(letter)
  }
  return letters
}

/**
 * The rows of a project with a page, whose build is then named.
 */
const WITH_PAGE = ['a', 'b', 'e', 'f', 'h', 'j', 'k', 'm', 'n', 'o', 'p']

describe('a build with no page’s manifest', () => {
  it('AC-layer-order-default-13: D-any-manifest, any manifest file of the project’s own taken for a page’s, reds the app of handlers alone', async () => {
    const [plain] = handlerOnlyRows()

    expect(await redRows('D-any-manifest', [plain!])).toEqual([plain!.name])
  })

  it('AC-layer-order-default-14: D-no-none, no warning under the default, reds every row with a page and no other', async () => {
    expect(await redLetters('D-no-none', noPageManifestRows())).toEqual(WITH_PAGE)
  })

  it('AC-layer-order-default-14: D-atoms, only a build whose CSS holds atoms named, reds the copies with no atom and no other', async () => {
    const rows = Object.values(noPageManifestRows()).flat()
    const withPage = rows.filter((row) => row.says.length > 0)

    expect(await redRows('D-atoms', rows)).toEqual(
      namesOf(withPage).filter((name) => name.includes(', no atom')),
    )
  })

  it('AC-layer-order-default-14: D-app-only, src/app never looked at, reds row b and no other', async () => {
    expect(await redLetters('D-app-only', noPageManifestRows())).toEqual(['b'])
  })
})

describe('a manifest file that gives no route', () => {
  it('AC-layer-order-default-16: D-any-manifest reds rows a and c, and row b, whose handler’s file it names too, and leaves row d', async () => {
    expect(await redLetters('D-any-manifest', pageFileRows())).toEqual(['a', 'b', 'c'])
  })

  it('AC-layer-order-default-17: D-routeless-warnless, only a file that could not be read as data named, reds rows g and m and no other', async () => {
    expect(await redLetters('D-routeless-warnless', routelessRows())).toEqual(['g', 'm'])
  })
})

describe.each(APP_DIRECTORIES)('lists in a shape the check does not read, %s', (appDirectory) => {
  it('AC-layer-order-default-18: D-shape-silent, a shape that is not read taken for no entries, reds every row', async () => {
    const rows = Object.values(shapeRows(appDirectory)).flat()

    expect(await redRows('D-shape-silent', rows)).toEqual(namesOf(rows))
  })

  it('AC-layer-order-default-18: D-shape-beside, a slot’s manifest set aside for a page whose lists were not read, reds row f and no other', async () => {
    expect(await redLetters('D-shape-beside', shapeRows(appDirectory))).toEqual(['f'])
  })

  it('AC-layer-order-default-18: D-app-only reds row e of src/app where a route is read beside it, and leaves that of app', async () => {
    const { e = [] } = shapeRows(appDirectory)
    const besideRead = e.filter((row) => !row.name.includes('every route'))

    expect(await redRows('D-app-only', e)).toEqual(
      appDirectory === 'app' ? [] : namesOf(besideRead),
    )
  })

  it('AC-layer-order-default-19: D-shape-empty, a list that lists nothing taken for a shape that is not read, reds the page with no CSS', async () => {
    const rows = emptyRows(appDirectory)

    expect(await redRows('D-shape-empty', rows)).toEqual(namesOf(rows))
  })
})
