/**
 * Entries that share one file, by their paths alone, with which of them Next.js shows with a page,
 * as `next build` on Turbopack lists real files; and each clause of the rule taken out or bent, with
 * a row it gets wrong. Not a test file and registers no tests.
 */
import type { Mutation } from '../layer-order-strict-synth-variant.ts'

const PHOTO = 'app/photo/page'
const M = 'app/@modal'

/**
 * A row: the entries that share a file, the page, every App Router entry of the project, and the
 * sharing entries the page shows.
 */
export interface PathsRow {
  readonly entries: readonly string[]
  readonly page: string
  readonly shown: readonly string[]
  readonly sharing: readonly string[]
}

const row = (
  sharing: readonly string[],
  page: string,
  entries: readonly string[],
  shown: readonly string[],
): PathsRow => ({ entries, page, shown, sharing })

/**
 * The entries of an app with `/photo` and a modal slot, with `more`.
 */
const app = (...more: readonly string[]): string[] => [
  'app/layout',
  'app/page',
  PHOTO,
  `${M}/default`,
  ...more,
]

/**
 * A row whose sharing entries are `/photo`'s page and `entry`, which the project holds too.
 */
const besidePhoto = (entry: string, isShown: boolean): PathsRow =>
  row([PHOTO, entry], PHOTO, app(entry), isShown ? [PHOTO, entry] : [PHOTO])

export const PATHS: Readonly<Record<string, PathsRow>> = {
  'intercepting slot page': besidePhoto(`${M}/(.)photo/page`, false),
  'slot page of another path': besidePhoto(`${M}/other/page`, false),
  'slot page of the same path': besidePhoto(`${M}/photo/page`, true),
  'slot page in a route group': besidePhoto(`${M}/(g)/photo/page`, true),
  'slot page of a dynamic segment': besidePhoto(`${M}/[id]/page`, false),
  'slot catch-all page': besidePhoto(`${M}/[...all]/page`, true),
  'slot catch-all page at the slot itself': row(
    ['app/page', `${M}/[...all]/page`],
    'app/page',
    app(`${M}/[...all]/page`),
    ['app/page'],
  ),
  'two catch-all pages': row(
    [`${M}/[...all]/page`, `${M}/photo/[...all]/page`],
    'app/photo/x/page',
    app('app/photo/x/page', `${M}/[...all]/page`, `${M}/photo/[...all]/page`),
    [`${M}/photo/[...all]/page`],
  ),
  'slot default with no slot page': row([PHOTO, `${M}/default`], PHOTO, app(), [
    PHOTO,
    `${M}/default`,
  ]),
  'slot default beside a slot page': row([PHOTO, `${M}/default`], PHOTO, app(`${M}/photo/page`), [
    PHOTO,
  ]),
  'slot default deeper in the slot': row(
    [`${M}/default`, `${M}/photo/default`],
    PHOTO,
    app(`${M}/photo/default`),
    [`${M}/photo/default`],
  ),
  'default above the page': row([PHOTO, 'app/default'], PHOTO, app('app/default'), [PHOTO]),
  'default beside the page': row([PHOTO, 'app/photo/default'], PHOTO, app('app/photo/default'), [
    PHOTO,
  ]),
  'default beside the slot the page is in': row(
    [`${M}/other/page`, 'app/default'],
    `${M}/other/page`,
    app('app/default', `${M}/other/page`),
    [`${M}/other/page`, 'app/default'],
  ),
  'default above a page in a deeper slot': row(
    ['app/photo/@m/x/page', 'app/default'],
    'app/photo/@m/x/page',
    ['app/layout', 'app/default', 'app/photo/@m/x/page', 'app/photo/@m/default'],
    ['app/photo/@m/x/page'],
  ),
  'default beside an intercepting page': row(
    [`${M}/(.)photo/page`, 'app/default'],
    `${M}/(.)photo/page`,
    app('app/default', `${M}/(.)photo/page`),
    [`${M}/(.)photo/page`],
  ),
  'slot layout over its default': row(
    ['app/photo/layout', `${M}/layout`],
    PHOTO,
    app('app/photo/layout', `${M}/layout`),
    ['app/photo/layout'],
  ),
  'slot layout over its page': row(
    ['app/photo/layout', `${M}/layout`],
    PHOTO,
    app('app/photo/layout', `${M}/layout`, `${M}/photo/page`),
    ['app/photo/layout', `${M}/layout`],
  ),
  'slot template beside a page of another path': row(
    [PHOTO, `${M}/other/template`],
    PHOTO,
    app(`${M}/other/template`, `${M}/other/page`),
    [PHOTO],
  ),
  'slot in a slot': row(
    [PHOTO, `${M}/photo/@in/page`],
    PHOTO,
    app(`${M}/photo/page`, `${M}/photo/@in/page`),
    [PHOTO, `${M}/photo/@in/page`],
  ),
  'layout and page of one route': row(['app/photo/layout', PHOTO], PHOTO, app('app/photo/layout'), [
    'app/photo/layout',
    PHOTO,
  ]),
  'slot page of the same dynamic segment': row(
    ['app/[id]/page', `${M}/[id]/page`],
    'app/[id]/page',
    app('app/[id]/page', `${M}/[id]/page`),
    ['app/[id]/page', `${M}/[id]/page`],
  ),
  'default above a page that intercepts two levels up': row(
    ['app/feed/@m/(..)photo/page', 'app/feed/default'],
    'app/feed/@m/(..)photo/page',
    app('app/feed/default', 'app/feed/@m/(..)photo/page'),
    ['app/feed/@m/(..)photo/page'],
  ),
  'default above a page that intercepts from the root': row(
    ['app/feed/@m/(...)photo/page', 'app/feed/default'],
    'app/feed/@m/(...)photo/page',
    app('app/feed/default', 'app/feed/@m/(...)photo/page'),
    ['app/feed/@m/(...)photo/page'],
  ),
  'default above a page below an intercepted folder': row(
    [`${M}/(.)shop/item/page`, 'app/default'],
    `${M}/(.)shop/item/page`,
    app('app/default', `${M}/(.)shop/item/page`),
    [`${M}/(.)shop/item/page`],
  ),
  'none that the rules place': row(
    ['app/x/page', 'app/x/default'],
    PHOTO,
    app('app/x/page', 'app/x/default'),
    ['app/x/page', 'app/x/default'],
  ),
}

/**
 * Each clause taken out or bent, the text it replaces, and a row it gets wrong.
 */
export const PATH_MUTANTS: readonly (readonly [name: string, mutation: Mutation, row: string])[] = [
  [
    'any slot path answers',
    ['named.every((segment, index) => segment === url[index])', 'named.length >= 0'],
    'intercepting slot page',
  ],
  [
    'a route group is part of the URL',
    ['!ROUTE_GROUP.test(folder) && !isSlot(folder)', '!isSlot(folder)'],
    'slot page in a route group',
  ],
  [
    'a catch-all is read as a name',
    ['segments.filter((segment) => !CATCH_ALL.test(segment))', 'segments'],
    'slot catch-all page',
  ],
  [
    '[...all] needs no segment',
    ["catchAll?.startsWith('[...') !== true", 'true'],
    'slot catch-all page at the slot itself',
  ],
  [
    'a shorter path answers',
    [': catchAll !== undefined', ': true'],
    'default beside the slot the page is in',
  ],
  [
    'the least named page wins',
    ['url.length + 1 + named.length', 'url.length + 1 - named.length'],
    'two catch-all pages',
  ],
  [
    'a default goes before a page',
    ['url.length + 1 + named.length', '0'],
    'slot default beside a slot page',
  ],
  [
    'the least named default wins',
    ['return named.length', 'return 0'],
    'slot default deeper in the slot',
  ],
  [
    'an intercepted route is answered by any path',
    ['(!isWhole && url.some((segment) => INTERCEPTING.test(segment)))', 'false'],
    'default beside an intercepting page',
  ],
  [
    'a default above always shows',
    ['return isSlot(at[own.length]) && leafBelow', 'return leafBelow'],
    'default above a page in a deeper slot',
  ],
  [
    'no default above shows',
    ['return isSlot(at[own.length]) &&', 'return false &&'],
    'default beside the slot the page is in',
  ],
  [
    'a default keeps the layout of its folder',
    ["return own.length < at.length || !leaf.endsWith('/default')", 'return true'],
    'slot layout over its default',
  ],
  [
    'only one slot deep',
    [
      'leaf = leafBelow(own.slice',
      'if (leaf !== page) return false\n    leaf = leafBelow(own.slice',
    ],
    'slot in a slot',
  ],
  [
    'a slot inside a folder answers for the folder',
    ['folders.some((name) => isSlot(name)) ? -1 : matchOf', 'matchOf'],
    'default beside the slot the page is in',
  ],
  [
    'nothing found counts nothing',
    ['return shown.length > 0 ? shown : sharing', 'return shown'],
    'none that the rules place',
  ],
  [
    'a dynamic segment is not matched by itself',
    ['segment === url[index])', "segment === url[index] && !segment.startsWith('['))"],
    'slot page of the same dynamic segment',
  ],
  [
    'only (.) intercepts',
    [String.raw`/^\(\.{1,3}\)/u`, String.raw`/^\(\.\)/u`],
    'default above a page that intercepts two levels up',
  ],
  [
    'an interception from the root is not one',
    [String.raw`/^\(\.{1,3}\)/u`, String.raw`/^\(\.{1,2}\)/u`],
    'default above a page that intercepts from the root',
  ],
  [
    'only the last folder can intercept',
    ['url.some((segment) => INTERCEPTING.test(segment))', "INTERCEPTING.test(url.at(-1) ?? '')"],
    'default above a page below an intercepted folder',
  ],
]
