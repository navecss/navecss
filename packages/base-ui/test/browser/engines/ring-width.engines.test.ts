/**
 * AC-scaling-lengths-11: a ring width of the wrong type does not take the active option's band or
 * the Slider's bar away, in the stylesheet or in a component copied from the registry.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  PACKAGE_PARTS,
  type PartClasses,
  partProblems,
  partsScene,
  widthProblems,
} from './support/ring-parts.ts'
import {
  closeScenes,
  openScene,
  overrides,
  problemsAtRoots,
  type Scene,
  stylesheet,
  tokens,
  withText,
} from './support/scene.ts'

const ITEMS = import.meta.glob<string>('../../../dist/registry/base-ui-*.json', {
  eager: true,
  import: 'default',
  query: '?raw',
})

/**
The CSS Module a component's registry item copies into a project, its class names as written.
 */
const moduleOf = (name: string): string => {
  const text = Object.entries(ITEMS).find(([path]) => path.endsWith(`/base-ui-${name}.json`))?.[1]
  const item = JSON.parse(text ?? '{}') as {
    files?: { content?: string; path: string }[]
  }
  const css = item.files?.find(({ path }) => path.endsWith('.module.css'))?.content
  if (css === undefined) throw new Error(`the registry has no stylesheet for ${name}`)
  return css
}

const REGISTRY_PARTS: PartClasses = {
  option: 'class="item activeOption"',
  thumb: 'class="sliderThumb"',
}

const SOURCES: readonly (readonly [string, readonly string[], PartClasses])[] = [
  ['the stylesheet', [stylesheet], PACKAGE_PARTS],
  ['the Slider and Combobox modules', [moduleOf('slider'), moduleOf('combobox')], REGISTRY_PARTS],
  [
    'the Slider and Autocomplete modules',
    [moduleOf('slider'), moduleOf('autocomplete')],
    REGISTRY_PARTS,
  ],
]

afterEach(closeScenes)

const open = (parts: PartClasses, sheets: readonly string[], width: string): Scene =>
  openScene(partsScene(parts), [
    tokens,
    ...sheets,
    overrides({ '--nave-border-width-focus': width }),
  ])

describe.each(SOURCES)(
  'AC-scaling-lengths-11 covers: R8a, R13 (the ring width in %s)',
  (_, sheets, parts) => {
    it.each(['red', '2', 'thin'])('keeps the band, the ring and the bar at %s', (width) => {
      const page = open(parts, sheets, width)

      expect(problemsAtRoots(page, () => partProblems(page))).toEqual([])
    })

    it.each(['3px', '0.25rem'])('draws all three %s wide', (width) => {
      const page = open(parts, sheets, width)

      expect(problemsAtRoots(page, () => widthProblems(page, width))).toEqual([])
    })
  },
)

describe('AC-scaling-lengths-11 covers: R8a (what the registered property is for)', () => {
  it('control: without it a width of red takes the band and the bar', () => {
    const bare = withText(stylesheet, /@property --_nave-ring-width\s*\{[^}]*\}/, '')
    const page = open(PACKAGE_PARTS, [bare], 'red')
    const problems = problemsAtRoots(page, () => partProblems(page), [16]).join('\n')

    expect(problems).toContain('band')
    expect(problems).toContain('horizontal bar')
    expect(problems).toContain('vertical bar')
  })
})
