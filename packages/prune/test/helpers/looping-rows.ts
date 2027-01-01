/**
 * What Turbopack is given for each project whose links loop, as what it is given for the same project
 * without them and the difference between the two. The source that is run is the package's or a copy
 * of it; what is expected is always from the package's. Not a test file and registers no tests.
 */
import type { LoopingProject } from './looping-links.ts'
import type { LoopDeclared, RunChoice } from './looping-messages.ts'

import { DECLARED_PROJECTS, LOOPING_PROJECTS, withoutLoops } from './looping-links.ts'
import { changed, declaredIn, loopingProject } from './looping-messages.ts'

const EXTENSIONS = ['cjs', 'cts', 'js', 'json', 'jsx', 'mjs', 'mts', 'ts', 'tsx']
const SCRIPT_EXTENSIONS = EXTENSIONS.filter((extension) => extension !== 'json')
const ROOT_NAMES = ['instrumentation', 'instrumentation-client', 'mdx-components', 'proxy']

/**
 * The files an import of `place` could resolve to.
 */
const namesOf = (place: string): string[] => EXTENSIONS.map((extension) => `${place}.${extension}`)

/**
 * A directory that is not declared, by its line, and the files that are named for it.
 */
interface Difference {
  readonly directories?: Readonly<Record<string, string | undefined>>
  readonly files?: readonly string[]
}

/**
 * What differs where the top of the project is not declared: the files Next.js runs by their name
 * there are named in place of the pattern they match.
 */
function namedAtTop(extensions: readonly string[]): Difference {
  const line = `. {${ROOT_NAMES.join(',')}}.{${extensions.join(',')}}`
  return {
    directories: { [line]: undefined },
    files: ROOT_NAMES.flatMap((name) => extensions.map((extension) => `${name}.${extension}`)),
  }
}

/**
 * What differs where `folder` is not declared and `names` are imported from it, besides `others`.
 */
const namedIn = (
  folder: string,
  names: readonly string[],
  others: Difference['directories'] = {},
): Difference => ({
  directories: { ...others, [`${folder} *`]: undefined },
  files: names.flatMap((name) => namesOf(`${folder}/${name}`)),
})

export interface TurbopackRow {
  readonly difference: Difference
  readonly pageExtensions?: readonly string[]
  readonly project: LoopingProject
  /**
   * Its letter in the criterion, and which of its projects it is.
   */
  readonly row: string
}

const { a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p } = LOOPING_PROJECTS
const {
  'k, two folders further down': deepK,
  q,
  r,
  'r, also imported by its real path': twiceR,
  'r, a folder of components': linkedR,
  t,
} = DECLARED_PROJECTS
const APP_LISTED = { 'app **/*': 'app *' }
const SHOP_UNLISTED = { ...APP_LISTED, 'all/shop **/*': undefined }
const NOTHING: Difference = {}

/**
 * The files named for project o: one of the names is a folder's.
 */
const O_DIFFERENCE: Difference = {
  directories: { 'components *': undefined },
  files: namesOf('components/card').filter((file) => file !== 'components/card.js'),
}

export const TURBOPACK_ROWS: readonly TurbopackRow[] = [
  { row: 'a', project: a, difference: namedIn('components', ['card']) },
  { row: 'a, project m', project: m, difference: namedIn('../../shared', ['card']) },
  { row: 'b', project: b, difference: NOTHING },
  { row: 'b, project c', project: c, difference: NOTHING },
  { row: 'b, project d', project: d, difference: NOTHING },
  { row: 'b, project e', project: e, difference: NOTHING },
  { row: 'b, project n', project: n, difference: NOTHING },
  { row: 'f', project: f, difference: namedAtTop(SCRIPT_EXTENSIONS) },
  { row: 'f, project g', project: g, difference: namedAtTop(SCRIPT_EXTENSIONS) },
  {
    row: 'f, with a page extension of its own in the config',
    project: f,
    pageExtensions: ['page.tsx', 'jsx'],
    difference: namedAtTop([...SCRIPT_EXTENSIONS, 'page.tsx']),
  },
  { row: 'h', project: h, difference: namedIn('app/_p', ['card'], APP_LISTED) },
  { row: 'h, project i', project: i, difference: { directories: APP_LISTED } },
  { row: 'h, project j', project: j, difference: { directories: APP_LISTED } },
  { row: 'h, project k', project: k, difference: namedIn('app/_p', ['card'], APP_LISTED) },
  {
    row: 'h, project k with the link two folders further down',
    project: deepK,
    difference: { directories: APP_LISTED },
  },
  {
    row: 'l',
    project: l,
    difference: { directories: { ...APP_LISTED, 'app/shop **/*': undefined } },
  },
  { row: 'o', project: o, difference: O_DIFFERENCE },
  { row: 'p', project: p, difference: NOTHING },
  { row: 'q', project: q, difference: NOTHING },
  { row: 'r', project: r, difference: namedIn('all/shop', ['card'], SHOP_UNLISTED) },
  {
    row: 'r, also imported by its real path',
    project: twiceR,
    difference: namedIn('all/shop', ['card', 'side'], SHOP_UNLISTED),
  },
  {
    row: 'r, a folder of components reached through a link',
    project: linkedR,
    difference: namedIn('kit', ['card'], { 'ui *': undefined }),
  },
  {
    row: 't',
    project: t,
    difference: { directories: { 'app/.well-known **/*': 'app/.well-known *' } },
  },
]

const choiceOf = ({ pageExtensions }: TurbopackRow): RunChoice => ({
  bundler: 'turbopack',
  ...(pageExtensions !== undefined && { pageExtensions }),
})

/**
 * What the source in `source`, or this package's, declares for the project of the row.
 */
export function declaredFor(row: TurbopackRow, source?: string): LoopDeclared {
  const choice = choiceOf(row)
  return declaredIn(loopingProject(row.project), {
    ...choice,
    ...(source !== undefined && { source }),
  })
}

/**
 * What is declared without the links that loop, with the difference of the row.
 */
export function expectedOf(row: TurbopackRow): LoopDeclared {
  const without = declaredIn(loopingProject(withoutLoops(row.project)), choiceOf(row))
  return changed(without, row.difference)
}
