/**
 * AC-vite-css-target-21, -23 and -24: the fixtures that measured a build below the floor used to
 * reach it by stating no target, which now gets the floor. They state Vite's previous targets
 * instead, say so, and check that their build still lowers the CSS.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { NATIVE_ORDER_LIGHTNING_SOURCE } from './helpers/native-order-lightningcss-source.ts'
import { assertLowered, OLD, OLD_LC } from './helpers/previous-targets.ts'
import { outputsOf } from './helpers/vite-app.ts'
import { makeApp, type ScratchApp } from './helpers/vite-app.ts'
import { FLOOR, FLOOR_LC } from './helpers/vite-floor.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (relative: string): string => readFileSync(path.join(CORE_ROOT, relative), 'utf8')

/**
 * The opening comment block of `text`, as one line of prose.
 */
function docblockOf(text: string): string {
  const block = /^\/\*\*[\s\S]*?\*\//.exec(text)?.[0] ?? ''
  return block.replaceAll(/\s*\n\s*\*\s?/g, ' ')
}

/**
 * Every file under `directory`, recursively, skipping generated fixtures.
 */
function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name)
    if (name === 'fixtures' || name === 'node_modules') return []
    return statSync(full).isDirectory() ? filesUnder(full) : [full]
  })
}

const GENERATORS = [
  'scripts/generate-vite-plugin-fixtures.ts',
  'scripts/generate-native-order-lightningcss-fixture.ts',
  'scripts/generate-native-order-engine-fixtures.ts',
]

describe('AC-vite-css-target-21, -23 - the generators state Vite’s previous targets', () => {
  it.each(GENERATORS)('%s says so, and never "no floor keys" or "DEFAULT targets"', (file) => {
    const text = docblockOf(read(file))

    expect(text).toMatch(/previous default targets, stated explicitly/)
    expect(text).not.toMatch(/no floor keys|DEFAULT targets|Vite's default targets/)
  })

  it.each(GENERATORS)('%s imports the previous targets from their one home', (file) => {
    expect(read(file)).toContain("from '../test/helpers/previous-targets.ts'")
  })

  it.each(GENERATORS.slice(0, 2))('%s fails when its build no longer lowers', (file) => {
    expect(read(file)).toMatch(/assertLowered\(css, /)
  })

  it('the check names the cause when a build kept a nested rule', () => {
    expect(() => {
      assertLowered('.o{display:grid;&{display:flex}}', 'the fixture')
    }).toThrow(/the fixture: the build kept a nested & rule/)
    expect(() => {
      assertLowered('.o{display:grid}.o{display:flex}', 'the fixture')
    }).not.toThrow()
  })
})

describe('AC-vite-css-target-21, -23 - the browser tests say what their CSS was built at', () => {
  it.each([
    'test/browser/vite-plugin-winning-declarations.browser.test.ts',
    'test/browser/vite-lightningcss-default-targets.browser.test.ts',
  ])('%s reads "previous targets, stated"', (file) => {
    const text = read(file)

    expect(docblockOf(text)).toMatch(/previous (?:default )?targets, stated/)
    expect(text).not.toMatch(/at Vite's default targets|at default targets|default-targets build/)
  })
})

describe('AC-vite-css-target-21 - the winning-declarations fixture keeps its verdicts at the previous targets', () => {
  const SOURCE = '.o { display: grid; @nave flex; }\n.p { @nave flex; display: grid; }\n'
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp({
      'index.html': '<!doctype html><script type="module" src="/src/main.js"></script>',
      'src/main.js': "import './app.css'",
      'src/app.css': SOURCE,
    })
  })
  afterAll(() => app?.dispose())

  /**
   * The CSS of the generator's app built with `build` options added.
   */
  async function cssWith(options: object): Promise<string> {
    return outputsOf(
      await viteBuild({
        root: app.root,
        cacheDir: path.join(app.root, '.vite'),
        configFile: false,
        logLevel: 'silent',
        plugins: [navePlugin()],
        build: { write: false, ...options },
      }),
    ).css
  }

  it('the generated fixture equals the keep-old build', async () => {
    // Recorded, not asserted: this source builds to the same bytes with neither key set, since
    // `@nave flex` inlines a declaration and leaves no nesting to lower, so the verdicts do not
    // depend on the target; the build stays at the previous targets for fidelity to the original
    // criterion, and the nesting check guards it against a change to the source.
    const fixture = read('test/browser/fixtures/vite-plugin-default-targets.css')
    const keepOld = await cssWith({ target: 'baseline-widely-available' })

    expect(fixture).toBe(keepOld)
  }, 120_000)
})

describe('AC-vite-css-target-23 control - the previous-targets Lightning CSS build is its own case', () => {
  it('its CSS differs from the build stating neither key, and from the floor-keys build', async () => {
    const app = makeApp({
      'index.html': '<!doctype html><script type="module" src="/src/main.js"></script>',
      'src/main.js': "import './app.css'",
      'src/app.css': NATIVE_ORDER_LIGHTNING_SOURCE,
    })
    try {
      const cssWith = async (build: object, lightningcss: object): Promise<string> =>
        outputsOf(
          await viteBuild({
            root: app.root,
            cacheDir: path.join(app.root, '.vite'),
            configFile: false,
            logLevel: 'silent',
            plugins: [navePlugin()],
            build: { write: false, ...build },
            css: { transformer: 'lightningcss', ...lightningcss },
          }),
        ).css
      const previous = await cssWith({ cssTarget: OLD }, { lightningcss: { targets: OLD_LC } })
      const neither = await cssWith({}, {})
      const floor = await cssWith({ cssTarget: FLOOR }, { lightningcss: { targets: FLOOR_LC } })

      expect(previous).not.toBe(floor)
      expect(previous).not.toBe(neither)
    } finally {
      app.dispose()
    }
  }, 120_000)
})

describe('AC-vite-css-target-24 - no row reaches Vite’s defaults by leaving cssTarget unset', () => {
  it('no file under test/ writes cssTarget: undefined', () => {
    const holding = filesUnder(path.join(CORE_ROOT, 'test'))
      .filter((file) => file.endsWith('.ts') && !file.endsWith('vite-css-target-repointed.test.ts'))
      .filter((file) => /cssTarget:\s*undefined/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(CORE_ROOT, file))

    expect(holding).toEqual([])
  })
})
