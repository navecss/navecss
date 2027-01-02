/**
 * Where everything in an open Select is, and where its keys stop, as text and lengths that two
 * stylesheets can be compared by.
 */
import { byTestId } from './page.ts'
import { boxOf, openSelect, press, type SelectScene } from './select-scene.ts'
import { required } from './w7-lists.ts'

const ARROWS = ['up', 'down'] as const

/**
What a reading of the page found, by name: a length or a place in px, or anything else as text.
 */
export type Reading = ReadonlyMap<string, number | string>

const placeOf = (name: string, element: Element): [string, number][] => {
  const { height, left, top, width } = element.getBoundingClientRect()
  return Object.entries({ height, left, top, width }).map(([side, at]) => [`${name} ${side}`, at])
}

/**
The points of an arrow's box that the pointer reaches it at, a row of them per px of its height.
 */
const pointsOf = (arrow: HTMLElement): string => {
  const { bottom, left, top, width } = arrow.getBoundingClientRect()
  const rows = Array.from({ length: Math.floor(bottom - top) }, (_, row) => top + row + 0.5)
  const columns = Array.from({ length: 13 }, (_, index) => left + 1.5 + ((width - 3) / 12) * index)
  return rows
    .map((y) =>
      columns.map((x) => (document.elementFromPoint(x, y) === arrow ? '1' : '0')).join(''),
    )
    .join(' ')
}

const itemsOnShow = (): HTMLElement[] => {
  const popup = boxOf('popup')
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')].filter((item) => {
    const { bottom, top } = item.getBoundingClientRect()
    return bottom > popup.top && top < popup.bottom
  })
}

const layoutOf = (chosen: number): Reading => {
  const [text, value] = [boxOf(`text-${String(chosen)}`), boxOf('value')]
  const shown = ARROWS.map((direction) => byTestId(direction)).filter(
    (arrow) => arrow !== undefined,
  )
  return new Map<string, number | string>([
    ['side', required('popup').dataset.side ?? ''],
    ['text above', text.top - value.top],
    ['text beside', text.left - value.left],
    ...placeOf('popup', required('popup')),
    ...itemsOnShow().flatMap((item) => placeOf(item.dataset.testid ?? '', item)),
    ...shown.flatMap((arrow) => placeOf(arrow.dataset.testid ?? '', arrow)),
    ...shown.map((arrow): [string, string] => [
      `${arrow.dataset.testid ?? ''} points`,
      pointsOf(arrow),
    ]),
  ])
}

const itemInFocus = (after: string): [string, number | string][] => {
  const item = document.activeElement as HTMLElement
  return [[`${after} stops at`, item.dataset.testid ?? ''], ...placeOf(after, item)]
}

/**
Everything a person sees or points at, when the Select opens and after each key.
 */
export const readingOf = async (scene: SelectScene, sheet: string): Promise<Reading> => {
  const isLong = scene.count === 60
  const chosen = isLong ? 30 : 1
  await openSelect({ ...scene, chosen }, sheet)
  const reading = new Map(layoutOf(chosen))
  const keys = [
    ['ArrowDown', isLong ? 24 : 1],
    ['ArrowUp', isLong ? 28 : 1],
    ['Home', 1],
    ['End', 1],
  ] as const
  for (const [key, times] of keys) {
    await press(key, times)
    for (const [name, value] of itemInFocus(key)) reading.set(name, value)
  }
  return reading
}

const isAlike = (one?: number | string, other?: number | string): boolean =>
  typeof one === 'number' && typeof other === 'number'
    ? Math.abs(one - other) <= 0.5
    : one === other

export const differences = (one: Reading, other: Reading): string[] =>
  [...new Set([...one.keys(), ...other.keys()])]
    .filter((name) => !isAlike(one.get(name), other.get(name)))
    .map((name) => `${name}: ${String(one.get(name))}, not ${String(other.get(name))}`)
