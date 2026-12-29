/**
 * Which App Router entries Next.js shows with a page, told from their paths. Turbopack keys an
 * entry's stylesheets by the file a link leads to, so when two entries share that file, the key
 * does not say which of them the page shows. With a page come the entries of its folder and of the
 * folders above it, and, for each parallel-route slot of those folders, the `page` or `default`
 * that answers the page's URL there, with what is above that one in the slot. Next.js does not
 * document how it picks. This follows what `next build` lists for real files with Turbopack.
 */

const ROUTE_GROUP = /^\(.*\)$/u
const CATCH_ALL = /^\[{1,2}\.{3}/u
/**
 * A folder that intercepts a route, such as `(.)photo` or `(..)(..)photo`.
 */
const INTERCEPTING = /^\(\.{1,3}\)/u

/**
 * The entries that fill a folder: Next.js shows one of them, whichever answers the URL.
 */
const LEAF = /\/(?:default|page)$/u

const isSlot = (folder: string | undefined): boolean => folder?.startsWith('@') === true
const kindOf = (entry: string): string => entry.slice(entry.lastIndexOf('/') + 1)
const foldersOf = (entry: string): string[] => entry.split('/').slice(0, -1)

/**
 * The folders that are part of the URL: route groups and slots are not.
 */
export function urlSegments(folders: readonly string[]): string[] {
  return folders.filter((folder) => !ROUTE_GROUP.test(folder) && !isSlot(folder))
}

/**
 * How well a `page` or `default` in `folders` answers a URL, or -1 when it does not: any page
 * before a `default`, then the one that names more of the URL.
 */
function matchOf(folders: readonly string[], kind: string, url: readonly string[]): number {
  const segments = urlSegments(folders)
  const named = segments.filter((segment) => !CATCH_ALL.test(segment))
  const isNamed = named.every((segment, index) => segment === url[index])
  // An intercepted route is answered by its own path only.
  const isWhole = named.length === url.length
  if (!isNamed || (!isWhole && url.some((segment) => INTERCEPTING.test(segment)))) return -1
  if (kind === 'default') return named.length
  // `[...all]` needs a segment of its own, and `[[...all]]` does not.
  const catchAll = segments.find((segment) => CATCH_ALL.test(segment))
  const isAnswer = isWhole ? catchAll?.startsWith('[...') !== true : catchAll !== undefined
  return isAnswer ? url.length + 1 + named.length : -1
}

/**
 * The `page` or `default` Next.js shows below a folder for a URL, slots inside the folder left out.
 */
function leafBelow(
  folder: string,
  url: readonly string[],
  entries: readonly string[],
): string | undefined {
  let best: string | undefined
  let bestMatch = -1
  for (const entry of entries) {
    if (!entry.startsWith(`${folder}/`) || !LEAF.test(entry)) continue
    const folders = foldersOf(entry.slice(folder.length + 1))
    const match = folders.some((name) => isSlot(name)) ? -1 : matchOf(folders, kindOf(entry), url)
    if (match > bestMatch) [best, bestMatch] = [entry, match]
  }
  return best
}

/**
 * Whether an entry of the leaf's folder, or of one above it, is shown with the leaf: a layout, a
 * template or a boundary is, and a `page` or `default` only beside the slot the leaf is in.
 */
function isAboveShown(entry: string, leaf: string, entries: readonly string[]): boolean {
  const own = foldersOf(entry)
  const at = foldersOf(leaf)
  // A `default` is shown without the layout of its own folder.
  if (!LEAF.test(entry)) return own.length < at.length || !leaf.endsWith('/default')
  const url = urlSegments(at.slice(own.length))
  return isSlot(at[own.length]) && leafBelow(own.join('/'), url, entries) === entry
}

/**
 * Whether an entry is shown with a page: by the page itself, or by what a slot shows for it, then a
 * slot inside that slot.
 */
function isShown(entry: string, page: string, entries: readonly string[]): boolean {
  const own = foldersOf(entry)
  let leaf: string | undefined = page
  while (leaf !== undefined && leaf !== entry) {
    const at = foldersOf(leaf)
    const depth = own.findIndex((folder, index) => folder !== at[index])
    if (depth === -1) return isAboveShown(entry, leaf, entries)
    if (!isSlot(own[depth])) return false
    leaf = leafBelow(own.slice(0, depth + 1).join('/'), urlSegments(at.slice(depth)), entries)
  }
  return leaf === entry
}

/**
 * The entries of `sharing` that Next.js shows with a page, or all of them when this finds none: the
 * page lists their file, so one of them is shown where these rules do not say.
 * @param sharing The entries that share one file, project-relative.
 * @param page The page's entry, such as `app/shop/page`.
 * @param entries Every App Router entry of the project.
 */
export function shownWith(
  sharing: readonly string[],
  page: string,
  entries: readonly string[],
): readonly string[] {
  const shown = sharing.filter((entry) => isShown(entry, page, entries))
  return shown.length > 0 ? shown : sharing
}
