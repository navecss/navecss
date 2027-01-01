import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { type Adjacency, ADJACENCY } from '../../src/theming/adjacency-source.ts'
import { assertCoverageFloor, coverageCategories } from '../../src/theming/adjacency.ts'
import { composeThemingOutputs } from '../../src/theming/build-step.ts'
import {
  assertContrastFloors,
  checkSameStepLint,
  runContrastHarness,
} from '../../src/theming/contrast.ts'
import { type PipelineResult, runPipeline } from '../../src/theming/pipeline.ts'
import { ACHROMATIC_MAPPING, SEMANTIC_SLOTS } from '../../src/theming/semantics.ts'

/**
 * `feedback.danger` gains a hover and an active fill. They change the fill only: the label stays
 * `on-feedback.danger` in every state, and each fill is checked as text under that label and as
 * non-text on the three surfaces the resting fill is checked on.
 */

const REST = 'feedback.danger'
const HOVER = 'feedback.danger.hover'
const ACTIVE = 'feedback.danger.active'
const LABEL = 'on-feedback.danger'
const STATES = [HOVER, ACTIVE] as const
const SURFACES = ['surface.base', 'surface.raised', 'surface.overlay'] as const
const HOVER_NAME = '--nave-color-feedback-danger-hover'
const ACTIVE_NAME = '--nave-color-feedback-danger-active'

const TEAL = { l: 0.7859, c: 0.1316, h: 186.17 }
const DANGER = { l: 0.6357, c: 0.2072, h: 15.02 }
const ACHROMATIC = { l: 0.5, c: 0, h: 0 }

interface SeedSet {
  readonly danger: typeof DANGER
  readonly declaredTintHue: number
  readonly primary: typeof TEAL
}

const seeds = (primary = TEAL, danger = DANGER): SeedSet => ({
  primary,
  danger,
  declaredTintHue: 186.17,
})

/**
 * Generated seed sets, wider than the published build takes (it always uses the shipped danger
 * seed): the danger seed around the hue circle at a muted and a saturated chroma, each with a
 * chromatic and an achromatic primary.
 */
const GENERATED_SEEDS: readonly SeedSet[] = Array.from({ length: 24 }, (_, at) => at * 15).flatMap(
  (h) =>
    [0.05, 0.2].flatMap((c) =>
      [TEAL, ACHROMATIC].map((primary) => seeds(primary, { l: DANGER.l, c, h })),
    ),
)

const pairKey = ({ subject, against, class: kind }: Adjacency): string =>
  `${subject}|${against}|${kind}`

const STATE_PAIRS: readonly Adjacency[] = STATES.flatMap((state) => [
  { subject: LABEL, against: state, class: 'text' as const },
  ...SURFACES.map((surface) => ({ subject: state, against: surface, class: 'non-text' as const })),
])
const STATE_PAIR_KEYS = STATE_PAIRS.map((pair) => pairKey(pair))

const byText = (a: string, b: string): number => a.localeCompare(b)

const stepsOf = (result: PipelineResult, slot: string): string[] =>
  (['light', 'dark'] as const).map((scheme) => {
    const resolved = result.slots.find((s) => s.slot === slot && s.branch === scheme)?.resolved
    return resolved ? `${scheme} ${resolved.scale} ${resolved.step}` : `${scheme} nothing`
  })

const here = import.meta.dirname
const packageFile = (file: string): string =>
  readFileSync(path.resolve(here, '../..', file), 'utf8')

describe('AC-base-ui-bridge-63: the danger fill has a hover and an active colour', () => {
  it.each([
    ['the shipped default seed', TEAL],
    ['an achromatic seed', ACHROMATIC],
  ])('they take danger 700/200 and 800/150 under %s, and the rest does not move', (_, primary) => {
    const result = runPipeline(seeds(primary))
    expect(stepsOf(result, REST)).toEqual(['light danger 600', 'dark danger 300'])
    expect(stepsOf(result, HOVER)).toEqual(['light danger 700', 'dark danger 200'])
    expect(stepsOf(result, ACTIVE)).toEqual(['light danger 800', 'dark danger 150'])
    for (const state of STATES) expect(Object.keys(ACHROMATIC_MAPPING)).not.toContain(state)
  })

  it('they follow the rest in the slot list, ahead of the foreground role', () => {
    const at = SEMANTIC_SLOTS.indexOf(REST)
    expect(SEMANTIC_SLOTS.slice(at, at + 4)).toEqual([
      REST,
      HOVER,
      ACTIVE,
      'feedback.danger.foreground',
    ])
  })

  it('dist/tokens.css declares each once, as the light-dark() of its two steps', () => {
    const lines = packageFile('dist/tokens.css').split('\n')
    const { slots } = runPipeline(seeds())
    for (const [slot, name] of [
      [HOVER, HOVER_NAME],
      [ACTIVE, ACTIVE_NAME],
    ] as const) {
      const cssOf = (scheme: 'dark' | 'light'): string | undefined =>
        slots.find((s) => s.slot === slot && s.branch === scheme)?.css
      expect(lines.filter((line) => line.trimStart().startsWith(`${name}:`))).toEqual([
        `    ${name}: light-dark(${cssOf('light')}, ${cssOf('dark')});`,
      ])
    }
  })

  it('dist/tokens.d.ts, TOKENS.md and the agent guide of @navecss/core list both names', () => {
    const typed = packageFile('dist/tokens.d.ts')
    const tokensDoc = packageFile('TOKENS.md')
    const agentGuide = packageFile('../core/skills/navecss/SKILL.md')
    for (const name of [HOVER_NAME, ACTIVE_NAME]) {
      expect(typed).toContain(`'${name}'`)
      // "no": the danger scale comes from its own seed, so neither follows the tint.
      expect(tokensDoc).toMatch(new RegExp(String.raw`^\| \`${name}\`\s+\| no\s+\|$`, 'm'))
      expect(agentGuide).toMatch(new RegExp(`^- \`${name}\`$`, 'm'))
    }
  })
})

describe('AC-base-ui-bridge-63: the pairs of the two fills are declared and checked', () => {
  it('declares exactly eight pairs that name either fill', () => {
    const naming = ADJACENCY.filter((pair) =>
      STATES.some((state) => pair.subject === state || pair.against === state),
    )
    expect(naming.map((pair) => pairKey(pair)).toSorted(byText)).toEqual(
      STATE_PAIR_KEYS.toSorted(byText),
    )
  })

  it('computes the eight in both schemes, and all pass, over the shipped and the generated seeds', () => {
    for (const set of [seeds(), seeds(ACHROMATIC), ...GENERATED_SEEDS]) {
      const label = JSON.stringify(set)
      const result = runPipeline(set)
      const computed = runContrastHarness(result).filter(({ pair }) =>
        STATE_PAIR_KEYS.includes(pairKey(pair)),
      )
      expect(computed, label).toHaveLength(STATE_PAIRS.length * 2)
      expect(
        computed.filter(({ pass }) => !pass),
        label,
      ).toEqual([])
      expect(checkSameStepLint(result, 'nave'), label).toEqual([])
    }
  })

  it('the whole build still composes under both primary seeds', () => {
    expect(() => composeThemingOutputs({ seeds: seeds() })).not.toThrow()
    expect(() => composeThemingOutputs({ seeds: seeds(ACHROMATIC) })).not.toThrow()
  })

  it('a copy whose dark hover is the light value fails the contrast check, naming the pair (the control)', () => {
    const result = runPipeline(seeds())
    const light = result.slots.find((s) => s.slot === HOVER && s.branch === 'light')!
    const copy: PipelineResult = {
      ...result,
      slots: result.slots.map((s) =>
        s.slot === HOVER && s.branch === 'dark' ? { ...light, branch: 'dark' } : s,
      ),
    }
    expect(() => assertContrastFloors(runContrastHarness(result))).not.toThrow()
    expect(() => assertContrastFloors(runContrastHarness(copy))).toThrow(
      /on-feedback\.danger\b.*\bfeedback\.danger\.hover\b.*dark/s,
    )
  })
})

describe('AC-theming-53: the pairs of the two danger fills are part of the required minimum', () => {
  it('the shipped set covers the category', () => {
    expect(coverageCategories()).toHaveProperty('dangerFillStates', true)
    expect(() => assertCoverageFloor()).not.toThrow()
  })

  it.each(STATE_PAIRS.map((pair) => [pairKey(pair), pair] as const))(
    'a copy without %s fails, naming the category, and so does one that changes its class',
    (key, pair) => {
      const others = ADJACENCY.filter((declared) => pairKey(declared) !== key)
      expect(others).toHaveLength(ADJACENCY.length - 1)
      const reclassified: Adjacency = {
        ...pair,
        class: pair.class === 'text' ? 'non-text' : 'text',
      }
      expect(() => assertCoverageFloor(others)).toThrow('"dangerFillStates"')
      expect(() => assertCoverageFloor(others)).toThrow('not covered by the declared adjacency set')
      expect(() => assertCoverageFloor([...others, reclassified])).toThrow('"dangerFillStates"')
    },
  )
})
