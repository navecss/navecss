/**
 * The indicator of a selected item in the Select, the Combobox and the Listbox when the app gives it
 * nothing to show. Base UI fills it with a character of its own; the wrapper keeps it empty, which
 * is what the stylesheet draws the tick on. Anything the app does give it comes through.
 */
import { createRef, type ElementType, createElement as h, type ReactNode } from 'react'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import type { Source } from '../support/scenes.ts'

import { cleanup, render } from '../support/react.ts'
import { preparedOnce, removeScratchDirectories } from '../support/registry/render-prepare.ts'
import { loadBare, loadNave } from '../support/sources.ts'
import { loadNaveOver, type Minor, MINORS, runMinor } from '../support/w6-minors.ts'

const bare = await loadBare()
const nave = await loadNave()

const isAtFloor = runMinor().version === '1.3.0'
const ownLists = isAtFloor ? ['select', 'combobox'] : ['select', 'combobox', 'listbox']
const prepared = preparedOnce(ownLists, bare)

afterEach(cleanup)
afterAll(removeScratchDirectories)

type Parts = Readonly<Record<string, ElementType>>
type Props = Readonly<Record<string, unknown>>

/**
A list, open, with one item. It is selected unless `isSelected` says it is not.
 */
const listWith = (
  source: Source,
  subpath: string,
  indicator: Props,
  isSelected = true,
): ReactNode => {
  const parts = source(subpath) as Parts
  const value = isSelected ? 'one' : 'another'
  const mark = h(parts.ItemIndicator!, { 'data-mark': '', ...indicator })
  const list = h(parts.List!, {}, h(parts.Item!, { value: 'one' }, mark, 'One'))
  if (subpath === 'listbox') return h(parts.Root!, { defaultValue: value }, list)
  const popup = h(parts.Popup!, {}, list)
  return h(
    parts.Root!,
    { open: true, value },
    h(parts.Portal!, {}, h(parts.Positioner!, {}, popup)),
  )
}

const markOf = async (
  source: Source,
  subpath: string,
  indicator: Props,
  isSelected = true,
): Promise<Element> => {
  await render(listWith(source, subpath, indicator, isSelected) as never)
  const mark = document.querySelector('[data-mark]')
  if (mark === null) throw new Error('the indicator is not rendered')
  return mark
}

const minorsOfRun = (): readonly Minor[] =>
  isAtFloor ? [runMinor()] : MINORS.filter(({ version }) => version !== '1.3.0')

const naveAt = (minor: Minor): Promise<Source> =>
  minor.version === runMinor().version ? Promise.resolve(nave) : loadNaveOver(minor.alias)

const SOURCES = [
  ...minorsOfRun().map((minor) => ({
    lists: minor.version === runMinor().version ? ownLists : ['select', 'combobox'],
    load: () => naveAt(minor),
    name: `the package over Base UI ${minor.version}`,
  })),
  {
    lists: ownLists,
    load: async () => {
      const { copies } = await prepared()
      return copies
    },
    name: "the registry's copy",
  },
]

const icon = h('svg', { viewBox: '0 0 16 16' }, h('path', { d: 'm3 8 3 3 7-7' }))

/**
What an indicator holds: the tag of each element inside it, and its text.
 */
const heldBy = (mark: Element): string[] => [
  ...[...mark.querySelectorAll('*')].map(({ tagName }) => tagName),
  mark.textContent,
]
const ICON = ['svg', 'path', '']

const CASES = SOURCES.flatMap(({ lists, ...source }) =>
  lists.map((subpath) => ({ ...source, subpath })),
)

describe.each(CASES)('AC-base-ui-bridge-58: the $subpath, in $name', ({ load, subpath }) => {
  it('is empty when the app gives it no children, and keeps the rest of what Base UI sets', async () => {
    const ref = createRef<Element>()
    const mark = await markOf(await load(), subpath, { ref })

    expect(mark.matches('[data-selected]:empty')).toBe(true)
    expect(mark.getAttribute('aria-hidden')).toBe('true')
    expect(mark.tagName).toBe('SPAN')
    expect(ref.current).toBe(mark)
  })

  // eslint-disable-next-line unicorn/no-null -- null is what an app writes to show nothing
  it.each([undefined, null, false])('is empty when its children are %s', async (children) => {
    const mark = await markOf(await load(), subpath, { children })

    expect(mark.matches('[data-selected]:empty')).toBe(true)
  })

  it.each([
    ['an icon', icon, ICON],
    ['a text', 'Selected', ['Selected']],
    ['a zero', 0, ['0']],
  ])('shows what the app puts in it: %s', async (_name, children, expected) => {
    const mark = await markOf(await load(), subpath, { children })

    expect(heldBy(mark)).toEqual(expected)
  })

  it('takes the element of `render`, with what that element holds', async () => {
    const source = await load()
    const filled = await markOf(source, subpath, { render: h('b', {}, icon) })

    expect([filled.tagName, ...heldBy(filled)]).toEqual(['B', ...ICON])

    const empty = await markOf(source, subpath, { render: h('b') })

    expect([empty.tagName, empty.matches('[data-selected]:empty')]).toEqual(['B', true])
  })

  it('hands a `render` function no children', async () => {
    const seen: unknown[] = []
    await markOf(await load(), subpath, {
      render: ({ children, ...props }: { children?: ReactNode }) => {
        seen.push(children ?? 'none')
        return h('b', props)
      },
    })

    expect(new Set(seen)).toEqual(new Set(['none']))
  })

  it('is empty and says nothing of being selected when it is kept in an item that is not', async () => {
    const mark = await markOf(await load(), subpath, { keepMounted: true }, false)

    expect(mark.matches(':empty:not([data-selected])')).toBe(true)
  })
})

describe.each(ownLists)('AC-base-ui-bridge-58: the %s in Base UI itself', (subpath) => {
  it('holds a character of its own when it is given no children (control)', async () => {
    const mark = await markOf(bare, subpath, {})

    expect(mark.textContent).toBe('✔️')
  })
})
