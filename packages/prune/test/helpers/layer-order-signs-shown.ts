/**
 * The builds of an app where entries of one URL share a file through a symbolic link, with what the
 * check says of each: of the entries that share the file, those Next.js shows with the page are
 * judged and named. Each row has a twin with real files in the links' places, which the check reads
 * the same way. Not a test file and registers no tests.
 */
import type { LinkedApp } from './layer-order-signs-linked.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'

import { CONSUMER_FILE, PLAIN_FILE } from './layer-order-next.ts'
import { INVERTED, otherOf, stopOf } from './layer-order-placed-rows.ts'
import { linkedRow } from './layer-order-signs-linked.ts'

const PAGE = 'app/photo/page.jsx'
const M = 'app/@modal'
const DEFAULT = `${M}/default.jsx`
const STOPS = [stopOf('/photo', 'app/layout')]

/**
 * What a row is: the entries that share a file (`links`), the other files of the app, and what the
 * manifest of `/photo` lists, which holds only the entries Next.js shows there.
 */
interface ShownCase {
  readonly entries: Readonly<Record<string, readonly string[]>>
  readonly files: readonly string[]
  readonly links: Readonly<Record<string, string>>
  readonly says: SignRow['says']
}

/**
 * A case where the slot has a layout that registers all seven, and one more entry, no part of
 * `/photo`, is linked to the page.
 */
const unshownSlotPage = (place: string): ShownCase => ({
  entries: { layout: [PLAIN_FILE], '@modal/default': [], 'photo/page': INVERTED },
  files: [PAGE, DEFAULT, `${M}/layout.jsx`],
  links: { [`${M}/${place}/page.jsx`]: PAGE },
  says: STOPS,
})

/**
 * A case where a slot page shares the page's file and is listed with it.
 */
const listedSlotPage = (place: string): ShownCase => ({
  entries: { layout: [PLAIN_FILE], [`@modal/${place}/page`]: INVERTED, 'photo/page': INVERTED },
  files: [PAGE, DEFAULT],
  links: { [`${M}/${place}/page.jsx`]: PAGE },
  says: [otherOf('/photo', `${M}/${place}/page`)],
})

const CASES: Readonly<Record<string, readonly [name: string, shown: ShownCase]>> = {
  a: ['a modal that intercepts the page', unshownSlotPage('(.)photo')],
  b: ['a slot page of another path', unshownSlotPage('other')],
  c: ['a slot page of a dynamic segment', unshownSlotPage('[id]')],
  d: [
    'the default above the page',
    {
      entries: { layout: [PLAIN_FILE], '@modal/default': [], 'photo/page': INVERTED },
      files: [PAGE, DEFAULT],
      links: { 'app/default.jsx': PAGE },
      says: STOPS,
    },
  ],
  e: [
    'a slot default beside a slot page for the page',
    {
      entries: { layout: [PLAIN_FILE], '@modal/photo/page': [], 'photo/page': INVERTED },
      files: [PAGE, `${M}/photo/page.jsx`],
      links: { [DEFAULT]: PAGE },
      says: STOPS,
    },
  ],
  f: [
    'the layout of a slot that shows its default',
    {
      entries: {
        layout: [PLAIN_FILE],
        '@modal/default': [],
        'photo/layout': INVERTED,
        'photo/page': [],
      },
      files: [PAGE, DEFAULT, 'app/photo/layout.jsx'],
      links: { [`${M}/layout.jsx`]: 'app/photo/layout.jsx' },
      says: STOPS,
    },
  ],
  g: [
    'a slot default the page shows',
    {
      entries: { layout: [PLAIN_FILE], '@modal/default': INVERTED, 'photo/page': INVERTED },
      files: [PAGE],
      links: { [DEFAULT]: PAGE },
      says: [otherOf('/photo', `${M}/default`)],
    },
  ],
  h: ['a catch-all slot page', listedSlotPage('[...all]')],
  i: ['a slot page in a route group', listedSlotPage('(g)/photo')],
  j: [
    'a slot page and the default it takes the place of',
    {
      entries: {
        layout: [PLAIN_FILE],
        '@modal/photo/page': [CONSUMER_FILE],
        'photo/page': [],
      },
      files: [PAGE, `${M}/photo/page.jsx`],
      links: { [DEFAULT]: `${M}/photo/page.jsx` },
      says: [otherOf('/photo', `${M}/photo/page`)],
    },
  ],
}

const appOf = ({ entries, files, links }: ShownCase): LinkedApp => ({
  files,
  links,
  routes: [{ dir: 'photo', entries }],
})

/**
 * The same app with a real file in each link's place.
 */
const realOf = ({ entries, files, links, says }: ShownCase): ShownCase => ({
  entries,
  files: [...files, ...Object.keys(links)],
  links: {},
  says,
})

/**
 * The rows, by letter: the linked app, and its twin of real files.
 */
export const SHOWN_ROWS: Readonly<Record<string, SignRows>> = Object.fromEntries(
  Object.entries(CASES).map(([letter, [name, shown]]) => [
    letter,
    [
      linkedRow(`${letter}, ${name}`, appOf(shown), shown.says),
      linkedRow(`${letter}, ${name}, real files`, appOf(realOf(shown)), shown.says),
    ],
  ]),
)
