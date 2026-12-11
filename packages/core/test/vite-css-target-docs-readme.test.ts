/**
 * AC-vite-css-target-34 (no fence that runs `navePlugin()` states a floor key, and the Lightning
 * CSS fence is gone) and AC-vite-css-target-35 (the paragraphs that said the plugin sets no floor
 * now say what it sets, and equal the specified bytes).
 */
import { describe, expect, it } from 'vitest'

import { extractFences } from './doc-fences.ts'
import { floorSpellingsIn, REPO_ROOT } from './helpers/floor-spellings.ts'
import {
  fencesStatingFloorKeys,
  flat,
  lightningcssPart,
  navePluginFences,
  read,
  sectionOf,
} from './helpers/vite-css-target-docs.ts'
import {
  A1_ASTRO,
  A1_FLOOR_PARAGRAPH,
  A1_LIGHTNING_OPENING,
  A1_LIGHTNING_TAIL,
  A1_REQUIREMENTS,
  A2_CLOSING,
  A3_PARAGRAPH,
} from './vite-css-target-bytes.ts'

const CORE = 'packages/core/README.md'
const ATOMS = 'packages/core/CONSUMER-ATOMS.md'
const ROOT = 'README.md'
const ANCHOR = '`build.cssTarget` is the browser floor'

/**
 * Line 13 of the tokens README as it was before the change (no plugin runs on that route).
 */
const TOKENS_LINE_13 =
  "- **Browsers: Chrome and Edge 125, Firefox 128, Safari 18 (Baseline 2024).** Every semantic colour in the stylesheet is a `light-dark()` pair, and most of them are also derived with relative colour syntax. An older browser drops whichever of them it does not support, without an error: surfaces and text lose their colours. Your CSS build has to target the same floor, or it rewrites `light-dark()` into an emulation that a `color-scheme` set from script, or on part of the page, does not switch. [Why this floor, and how to set your build's target](https://github.com/navecss/navecss/blob/main/docs/04-adr/0005-browser-floor.md)."

const core = read(CORE)
const atoms = read(ATOMS)
const root = read(ROOT)

/**
 * Whether `text` still says the plugin sets no floor.
 */
const isSayingNoFloor = (text: string): boolean => /sets no floor/i.test(flat(text))

/**
 * A scratch Vite config fence that runs `navePlugin()`, with `extra` after the plugins.
 */
const scratchFence = (extra: string): string =>
  `\`\`\`ts\nimport { navePlugin } from '@navecss/core/vite'\nexport default { plugins: [navePlugin()],${extra} }\n\`\`\`\n`

/**
 * The fences that run `navePlugin()` in the four files that teach the Vite route, by place.
 */
function pluginFencesByPlace(): Record<string, ReturnType<typeof navePluginFences>> {
  return {
    'core Astro': navePluginFences(CORE, sectionOf(core, '#### Astro')),
    'core Vite': navePluginFences(CORE, sectionOf(core, '### Vite plugin setup')),
    'CONSUMER-ATOMS': navePluginFences(ATOMS, atoms),
    'root quick start': navePluginFences(ROOT, sectionOf(root, '## Quick start')),
  }
}

describe('AC-vite-css-target-34 — no fence that runs navePlugin() states a floor key, and the Lightning CSS fence is gone', () => {
  it('finds core’s Vite fence, core’s Astro fence, CONSUMER-ATOMS.md’s fence and the root quick start (a positive control on the finder)', () => {
    for (const [place, fences] of Object.entries(pluginFencesByPlace())) {
      expect(fences.length, place).toBeGreaterThan(0)
    }
  })

  it('none of those fences holds cssTarget or targets [red at HEAD: core Vite, CONSUMER-ATOMS.md and the root README do]', () => {
    const stating = Object.entries(pluginFencesByPlace()).flatMap(([place, fences]) =>
      fencesStatingFloorKeys(fences).map(() => place),
    )

    expect(stating).toEqual([])
  })

  it('core’s Lightning CSS part holds no fence with css.lightningcss.targets, and its opening says the plugin sets them too [red at HEAD]', () => {
    const part = lightningcssPart(core)

    expect(extractFences(CORE, part).filter((fence) => fence.body.includes('targets'))).toEqual([])
    expect(flat(part)).toMatch(/the plugin also sets `css\.lightningcss\.targets`/)
  })

  it('keeps base-ui’s cssTarget fence, the Next.js browserslist arrays of core and prune, and the tokens README line', () => {
    const baseUi = extractFences('packages/base-ui/README.md', read('packages/base-ui/README.md'))
    expect(baseUi.some((fence) => fence.body.includes('build: { cssTarget'))).toBe(true)

    const found = floorSpellingsIn(REPO_ROOT, [CORE, 'packages/prune/README.md'])
      .filter(({ spelling }) => spelling.tool === 'browserslist')
      .map(({ file }) => file)
    expect(found.toSorted((a, b) => a.localeCompare(b))).toEqual([CORE, 'packages/prune/README.md'])

    expect(read('packages/tokens/README.md').split('\n', 13)[12]).toBe(TOKENS_LINE_13)
  })

  it('control: a scratch Vite fence with the line restored reds the row, and one without it does not', () => {
    const restored = scratchFence("\n  build: { cssTarget: ['chrome125'] },")

    const clean = scratchFence('')

    expect(fencesStatingFloorKeys(navePluginFences(ROOT, restored))).toHaveLength(1)
    expect(fencesStatingFloorKeys(navePluginFences(ROOT, clean))).toHaveLength(0)
  })
})

describe('AC-vite-css-target-35 — the paragraphs that said the plugin sets no floor now say what it sets', () => {
  it('none of core’s README, CONSUMER-ATOMS.md or the root README says the plugin sets no floor [red at HEAD]', () => {
    expect([core, atoms, root].filter((text) => isSayingNoFloor(text))).toEqual([])
  })

  it('control: the detector reads the words it forbids', () => {
    expect(isSayingNoFloor('The plugin sets no floor of its own: that floor is')).toBe(true)
    expect(isSayingNoFloor('The plugin sets the floor.')).toBe(false)
  })

  it.each([
    { unit: 'the Requirements bullet', file: CORE, bytes: A1_REQUIREMENTS },
    { unit: 'the floor paragraph', file: CORE, bytes: A1_FLOOR_PARAGRAPH },
    { unit: 'the Lightning CSS opening', file: CORE, bytes: A1_LIGHTNING_OPENING },
    {
      unit: 'the Lightning CSS tail, which now ends its paragraph',
      file: CORE,
      bytes: A1_LIGHTNING_TAIL,
      after: ' **The end of every build is checked.**',
    },
    { unit: 'the Astro paragraph', file: CORE, bytes: A1_ASTRO },
    {
      unit: 'CONSUMER-ATOMS.md’s closing sentence, which now follows the fence directly',
      file: ATOMS,
      bytes: A2_CLOSING,
      before: '``` ',
    },
    { unit: 'the root README paragraph', file: ROOT, bytes: A3_PARAGRAPH },
  ])(
    '$unit equals Appendix A’s bytes, whitespace-flattened [red at HEAD]',
    ({ after = '', before = '', bytes, file, unit }) => {
      const isHolds = flat(read(file)).includes(`${before}${flat(bytes)}${after}`)

      expect(isHolds, `${file} does not hold ${unit}`).toBe(true)
    },
  )

  it('states, independent of the bytes, what the plugin sets, what a stated target does, what the target covers and the warning', () => {
    const setup = flat(sectionOf(core, '### Vite plugin setup'))
    const statements: [string, string, RegExp][] = [
      [
        'the default',
        setup,
        /sets it when your config sets neither `build\.cssTarget` nor `build\.target`/,
      ],
      ['Lightning CSS', flat(lightningcssPart(core)), /also sets `css\.lightningcss\.targets`/],
      [
        'a stated target',
        setup,
        /`build\.cssTarget` or `build\.target` you set yourself is used as you wrote it/,
      ],
      ['what the target covers', setup, /all the CSS the build writes/],
      ['the warning', setup, /`vite build` warns when a CSS target is below the floor/],
    ]

    for (const [name, text, pattern] of statements) {
      expect(pattern.test(text), `core README does not state ${name}`).toBe(true)
    }
  })

  it('still has a paragraph of the Vite setup opening with the anchor the used-atoms test reads [unchanged]', () => {
    const paragraphs = sectionOf(core, '### Vite plugin setup').split(/\n\s*\n/)

    expect(paragraphs.some((paragraph) => paragraph.startsWith(ANCHOR))).toBe(true)
  })
})
