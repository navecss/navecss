/**
 * One app of real files, every entry with a stylesheet of its own, so the manifest of each page
 * says which entries Next.js shows with it. Each key of `TREES` is a folder of `app/` that holds
 * the entries listed for it. Not a test file and registers no tests.
 */
import path from 'node:path'

const list = (entries: string): readonly string[] => entries.split(' ')

export const TREES: Readonly<Record<string, readonly string[]>> = {
  s1: list(
    'layout page default @m/default @m/layout @m/template @m/(.)photo/page @m/(.)photo/layout photo/page photo/deep/page photo/template',
  ),
  s2: list(
    'layout @m/default @m/layout @m/photo/page @m/photo/default @m/photo/layout @m/photo/template @m/photo/loading photo/page other/page default',
  ),
  s3: list(
    'layout @m/[...all]/page @m/[...all]/layout @m/default @m/layout photo/page x/y/page page default',
  ),
  s4: list('layout @m/[id]/page @m/[id]/layout @m/default photo/page default'),
  s5: list(
    'layout @m/photo/default @m/photo/layout @m/default @m/layout photo/page photo/x/page default',
  ),
  s6: list(
    'layout @m/photo/layout @m/photo/page @m/photo/@in/page @m/photo/@in/default @m/default photo/page y/page default',
  ),
  s7: list('layout @m/photo/page @m/default [...all]/page [...all]/layout default'),
  s8: list('layout @a/photo/page @a/default @b/photo/page @b/photo/layout @b/default default'),
  s9: list(
    'layout @m/(g)/photo/page @m/(g)/layout @m/(g)/photo/layout @m/default (h)/photo/page (h)/layout z/page default',
  ),
  s10: list('layout @m/[[...all]]/page @m/default photo/page default'),
  s11: list(
    'layout @m/photo/[...all]/page @m/[...all]/page @m/default photo/x/page photo/page y/page default',
  ),
  s12: list(
    'layout photo/layout photo/@m/page photo/@m/default photo/@m/template photo/@m/layout photo/page photo/default photo/z/page',
  ),
  s13: list(
    'layout @a/(.)photo/page @a/default @b/photo/page @b/[...all]/page @b/default photo/page page default',
  ),
  s14: list('layout @m/other/layout @m/other/page @m/other/template @m/default photo/page default'),
  s15: list('layout @m/page @m/default @m/layout @m/template page photo/page default'),
  s16: list('layout @m/[id]/page @m/default [id]/page default'),
  s17: list(
    'layout @m/photo/@in/page @m/photo/@in/default @m/photo/default @m/default photo/page default',
  ),
  s18: list(
    'layout photo/page photo/loading photo/error photo/not-found photo/template photo/deep/page loading error not-found template',
  ),
  s19: list(
    'layout @m/[...all]/page @m/photo/default @m/photo/layout @m/default photo/page photo/x/page y/page default',
  ),
  s20: list('layout @m/(g)/default @m/(g)/layout @m/default @m/layout photo/page default'),
  s21: list(
    'layout @m/photo/x/page @m/photo/default @m/photo/layout @m/default photo/page photo/x/page default',
  ),
  s22: list(
    'layout @m/photo/[...all]/page @m/photo/default @m/[...all]/page @m/default photo/page photo/x/page default',
  ),
  s23: list(
    'layout @m/photo/@in/page @m/photo/@in/default @m/photo/layout @m/default @m/layout photo/page default',
  ),
  s24: list(
    'layout (g)/layout (g)/@m/photo/page (g)/@m/default (g)/photo/page other/page (g)/default default',
  ),
  s25: list(
    'layout @m/@in/default @m/@in/layout @m/@in/z/page @m/default @m/layout @m/template photo/page z/page default',
  ),
  s26: list(
    'layout feed/layout feed/@m/(..)photo/page feed/@m/default feed/@m/layout feed/page feed/default photo/page default',
  ),
  s27: list(
    'layout @m/photo/@in/default @m/photo/@in/x/page @m/photo/layout @m/photo/default @m/default photo/page photo/x/page default',
  ),
  s28: list(
    'layout [...all]/page [...all]/@m/page [...all]/@m/default @n/[...all]/page @n/default y/page default',
  ),
  s29: list(
    'layout @m/photo/page @m/[...all]/page @m/default @m/(g)/[...z]/default photo/page y/page default',
  ),
  s30: list('layout @m/(g)/page @m/(g)/layout @m/default (h)/page (h)/layout (h)/template default'),
  s31: list(
    'layout [u]/layout [u]/@m/[id]/page [u]/@m/default [u]/[id]/page [u]/page [u]/default default',
  ),
  s32: list('layout @m/[...all]/page @m/(g)/photo/default @m/default photo/page default'),
  s33: list(
    'layout @m/[id]/photo/page @m/[id]/[...all]/page @m/[...all]/page @m/default [id]/photo/page [id]/y/page default',
  ),
  s34: list(
    'layout @m/(.)photo/page @m/(.)photo/@in/page @m/(.)photo/@in/default @m/(.)photo/x/page @m/default photo/page photo/x/page page default',
  ),
  s35: list(
    'layout @n/default @n/feed/page @n/feed/(..)photo/page feed/layout feed/@m/(..)photo/page feed/@m/default feed/@k/default feed/@k/layout feed/page feed/default photo/page default',
  ),
  s36: list(
    'layout @n/default @n/layout feed/(..)photo/page feed/page feed/default photo/page default',
  ),
  s37: list('layout photo/layout photo/@m/x/page photo/@m/default default'),
}

const ROOT = ['layout', 'page', 'template', 'loading', 'not-found', 'global-error']

/**
 * Every entry of the app, project-relative and without its extension, the root's own first.
 */
export const ENTRIES: readonly string[] = [
  ...ROOT.map((entry) => `app/${entry}`),
  ...Object.entries(TREES).flatMap(([tree, entries]) =>
    entries.map((entry) => `app/${tree}/${entry}`),
  ),
]

/**
 * The files of the app: each entry imports a stylesheet of its own, named by its number.
 */
export function treeFiles(): Record<string, string> {
  const files: Record<string, string> = {}
  for (const [number, entry] of ENTRIES.entries()) {
    const directory = path.posix.dirname(entry)
    const kind = path.posix.basename(entry)
    files[`${directory}/e${number}.css`] = `.c${number} {\n  color: red;\n}\n`
    const isWrapper = kind === 'layout' || kind === 'template'
    let body = isWrapper ? '<>{p.children}</>' : '<p>x</p>'
    if (entry === 'app/layout') body = '<html lang="en"><body>{p.children}</body></html>'
    const client = kind.includes('error') ? "'use client'\n" : ''
    files[`${entry}.jsx`] =
      `${client}import './e${number}.css'\n\nexport default function E(p) {\n  return ${body}\n}\n`
  }
  return files
}

/**
 * Whether the entry can be shown beside the page at all, so whether its absence from the page's
 * manifest says something: the page, a layout at or above it outside any slot, an entry of a slot
 * of its folders, and a boundary at or above it.
 */
export function canBeBeside(entry: string, page: string): boolean {
  if (entry === page) return true
  const directory = page.slice(0, -'/page'.length)
  const isWithin = (folders: readonly string[]): boolean => {
    const parent = folders.join('/')
    return directory === parent || directory.startsWith(`${parent}/`)
  }
  const segments = entry.split('/')
  const slot = segments.findIndex((segment) => segment.startsWith('@'))
  if (slot !== -1) return isWithin(segments.slice(0, slot))
  return segments.at(-1) !== 'page' && isWithin(segments.slice(0, -1))
}
