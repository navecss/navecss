/**
 * The arrows, the clear button and the button that removes a chip when the app gives them nothing to
 * show. Base UI fills all but the last with a character of its own; the wrapper keeps them empty,
 * which is what the stylesheet draws on. Anything the app does give them comes through.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { createRef, type ElementType, createElement as h, type ReactNode } from 'react'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import type { Source, Ui } from '../support/scenes.ts'

import { loadWrappers } from '../support/feedback-minors.ts'
import { cleanup, render } from '../support/react.ts'
import { preparedOnce, removeScratchDirectories } from '../support/registry/render-prepare.ts'
import { recordCarried, recordRelated, unrecordedPairs } from '../support/row-pairs.ts'
import { loadBare, loadNave } from '../support/sources.ts'
import { EMPTY_PART_PAIRS } from '../support/vocabulary-pairs.ts'
import { loadNaveOver, type Minor, MINORS, runMinor } from '../support/w6-minors.ts'

type Parts = Readonly<Record<string, ElementType>>
type Props = Readonly<Record<string, unknown>>

const LISTS = ['select', 'combobox', 'autocomplete'] as const
const SUBPATHS = [...LISTS, 'navigation-menu']

const bare = await loadBare()
const nave = await loadNave()
const prepared = preparedOnce(SUBPATHS, bare)

afterEach(cleanup)
afterAll(removeScratchDirectories)

const selectWith = (parts: Parts, inTrigger: ReactNode, inPopup: ReactNode): ReactNode =>
  h(
    parts.Root!,
    { open: true, value: 'one' },
    h(parts.Trigger!, {}, inTrigger),
    h(
      parts.Portal!,
      {},
      h(
        parts.Positioner!,
        {},
        h(parts.Popup!, {}, inPopup, h(parts.List!, {}, h(parts.Item!, { value: 'one' }, 'One'))),
      ),
    ),
  )

const fieldWith = (parts: Parts, mark: ReactNode): ReactNode =>
  h(parts.Root!, { defaultValue: 'one', items: ['one'] }, h(parts.Input!), mark)

const chipWith = (parts: Parts, mark: ReactNode): ReactNode =>
  h(
    parts.Root!,
    { defaultValue: ['one'], items: ['one'], multiple: true },
    h(parts.Chips!, {}, h(parts.Chip!, {}, 'One', mark)),
  )

const menuWith = (parts: Parts, mark: ReactNode): ReactNode =>
  h(
    parts.Root!,
    {},
    h(parts.List!, {}, h(parts.Item!, { value: 'one' }, h(parts.Trigger!, {}, 'One', mark))),
  )

/**
Each part, the scene it is rendered in, what Base UI itself shows in it, and its element.
 */
const EMPTY_PARTS = [
  {
    own: '▼',
    part: 'Icon',
    subpath: 'select',
    tag: 'SPAN',
    tree: (parts: Parts, mark: ReactNode) => selectWith(parts, mark, undefined),
  },
  ...(
    [
      ['ScrollUpArrow', '▲'],
      ['ScrollDownArrow', '▼'],
    ] as const
  ).map(([part, own]) => ({
    own,
    part,
    subpath: 'select',
    tag: 'DIV',
    tree: (parts: Parts, mark: ReactNode) => selectWith(parts, undefined, mark),
  })),
  ...(['combobox', 'autocomplete'] as const).flatMap((subpath) => [
    { own: '▼', part: 'Icon', subpath, tag: 'SPAN', tree: fieldWith },
    { own: 'x', part: 'Clear', subpath, tag: 'BUTTON', tree: fieldWith },
  ]),
  { own: '', part: 'ChipRemove', subpath: 'combobox', tag: 'BUTTON', tree: chipWith },
  { own: '▼', part: 'Icon', subpath: 'navigation-menu', tag: 'SPAN', tree: menuWith },
] as const

type EmptyPart = (typeof EMPTY_PARTS)[number]

/**
The props that keep a part in the page whatever the state it follows.
 */
const keptProps = ({ part }: EmptyPart): Props =>
  part === 'Clear' || part.startsWith('Scroll') ? { keepMounted: true } : {}

const markOf = async (source: Source, tested: EmptyPart, props: Props): Promise<Element> => {
  const parts = source(tested.subpath) as Parts
  const mark = h(parts[tested.part]!, { 'data-mark': '', ...keptProps(tested), ...props })
  await render(tested.tree(parts, mark) as never)
  const element = document.querySelector('[data-mark]')
  if (element === null) throw new Error('the part is not rendered')
  return element
}

const isAtFloor = runMinor().version === '1.3.0'

const minorsOfRun = (): readonly Minor[] =>
  isAtFloor ? [runMinor()] : MINORS.filter(({ version }) => version !== '1.3.0')

/**
The four wrappers over the Base UI of a minor: the run's own, or the alias that installs it.
 */
const naveAt = async (minor: Minor): Promise<Source> => {
  if (minor.version === runMinor().version) return nave
  const lists = await loadNaveOver(minor.alias)
  const { 'navigation-menu': menu } = await loadWrappers(minor.alias)
  return (subpath) =>
    subpath === 'navigation-menu' ? (menu?.NavigationMenu as Ui) : lists(subpath)
}

const SOURCES = [
  ...minorsOfRun().map((minor) => ({
    load: () => naveAt(minor),
    name: `the package over Base UI ${minor.version}`,
  })),
  {
    load: async () => {
      const { copies } = await prepared()
      return copies
    },
    name: "the registry's copy",
  },
]

const icon = h('svg', { viewBox: '0 0 16 16' }, h('path', { d: 'm3 8 3 3 7-7' }))

/**
What a part holds: the tag of each element inside it, and its text.
 */
const heldBy = (mark: Element): string[] => [
  ...[...mark.querySelectorAll('*')].map(({ tagName }) => tagName),
  mark.textContent,
]
const ICON = ['svg', 'path', '']

const CASES = SOURCES.flatMap((source) => EMPTY_PARTS.map((tested) => ({ ...source, ...tested })))

describe.each(CASES)(
  'AC-base-ui-bridge-60: $subpath $part, in $name',
  ({ load, name: _name, ...tested }) => {
    it('is empty when the app gives it no children, and is the element Base UI makes', async () => {
      const ref = createRef<Element>()
      const mark = await markOf(await load(), tested, { ref })

      expect(mark.matches(':empty')).toBe(true)
      expect(mark.tagName).toBe(tested.tag)
      expect(mark.getAttribute('aria-hidden') === 'true').toBe(tested.tag !== 'BUTTON')
      expect(ref.current).toBe(mark)
    })

    // eslint-disable-next-line unicorn/no-null -- null is what an app writes to show nothing
    it.each([undefined, null, false])('is empty when its children are %s', async (children) => {
      const mark = await markOf(await load(), tested, { children })

      expect(mark.matches(':empty')).toBe(true)
    })

    it.each([
      ['an icon', icon, ICON],
      ['a text', 'Open', ['Open']],
      ['a zero', 0, ['0']],
    ])('shows what the app puts in it: %s', async (_case, children, expected) => {
      const mark = await markOf(await load(), tested, { children })

      expect(heldBy(mark)).toEqual(expected)
    })

    it('takes the element of `render`, with what that element holds', async () => {
      const source = await load()
      const tag = tested.tag.toLowerCase()
      const filled = await markOf(source, tested, { render: h(tag, { title: 'own' }, icon) })

      expect([filled.getAttribute('title'), ...heldBy(filled)]).toEqual(['own', ...ICON])

      const empty = await markOf(source, tested, { render: h(tag, { title: 'own' }) })

      expect([empty.getAttribute('title'), empty.matches(':empty')]).toEqual(['own', true])
    })

    it('hands a `render` function no children', async () => {
      const seen: unknown[] = []
      await markOf(await load(), tested, {
        render: ({ children, ...props }: { children?: ReactNode }) => {
          seen.push(children ?? 'none')
          return h(tested.tag.toLowerCase(), props)
        },
      })

      expect(new Set(seen)).toEqual(new Set(['none']))
    })
  },
)

describe.each(EMPTY_PARTS)('AC-base-ui-bridge-60: $subpath $part in Base UI itself', (tested) => {
  it(`holds "${tested.own}" when it is given no children (control)`, async () => {
    const mark = await markOf(bare, tested, {})

    expect(mark.textContent).toBe(tested.own)
  })
})

describe('AC-base-ui-bridge-60: the scroll arrows of the Select', () => {
  it.each([
    ['ScrollUpArrow', 'up'],
    ['ScrollDownArrow', 'down'],
  ])('%s says which way it points', async (part, direction) => {
    const tested = EMPTY_PARTS.find((candidate) => candidate.part === part)!
    const mark = await markOf(nave, tested, {})

    expect((mark as HTMLElement).dataset.direction).toBe(direction)
    recordCarried(mark, 'data-direction')
  })
})

const FIELD = { defaultValue: 'one', items: ['one'] }

describe.each(SOURCES)('AC-base-ui-bridge-60: the places of a field mark, in $name', ({ load }) => {
  it.each(['combobox', 'autocomplete'])(
    'has the roles the layout keys read in the InputGroup of %s',
    async (subpath) => {
      const parts = (await load())(subpath) as Parts
      await render(
        h(
          parts.Root!,
          FIELD,
          h(
            parts.InputGroup!,
            {},
            h(parts.Trigger!, {}, h(parts.Icon!, { 'data-mark': 'arrow' })),
            h(parts.Clear!, { 'data-mark': 'cross', keepMounted: true }),
            h(parts.Input!),
          ),
        ) as never,
      )
      const [arrow, cross] = ['arrow', 'cross'].map((name) =>
        document.querySelector(`[data-mark="${CSS.escape(name)}"]`)!,
      )
      const group = arrow!.closest('[role="group"]')!

      expect(cross!.parentElement).toBe(group)
      expect(group.querySelector('input')?.getAttribute('role')).toBe('combobox')
      recordRelated(arrow, group, 'role', 'group')
      recordRelated(cross, group, 'role', 'group')
    },
  )

  it('has the popup the dialog key reads on a Combobox trigger that holds the value', async () => {
    const parts = (await load())('combobox') as Parts
    await render(
      h(
        parts.Root!,
        { items: ['one'] },
        h(parts.Trigger!, {}, h(parts.Icon!, { 'data-mark': 'arrow' })),
      ) as never,
    )
    const arrow = document.querySelector('[data-mark="arrow"]')!
    const trigger = arrow.parentElement!

    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    recordRelated(arrow, trigger, 'aria-haspopup', 'dialog')
  })
})

it('AC-base-ui-bridge-60: covers every pair of the empty parts', () => {
  expect(unrecordedPairs(EMPTY_PART_PAIRS)).toEqual([])
})
