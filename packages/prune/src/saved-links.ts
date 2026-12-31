/**
 * Where each symbolic link webpack went through led, kept beside the cache webpack saves to disk.
 *
 * To see whether a path changed, webpack compares the date of the file it leads to, and in a build
 * the text when the dates differ. A link pointed at a file with the same date, as two files of one
 * `git clone` often have, or with the same text, looks unchanged: webpack keeps the page it built
 * from the old file, while this package's stylesheet follows the link to the new one. So when a
 * link of the list leads elsewhere at the next start, webpack is given another cache version, and
 * builds everything again once.
 *
 * It does not see a plain file replaced by a link to a file webpack takes for the same one: no link
 * was there to remember.
 */
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

import { ignoringFailure } from './ignoring-failure.ts'

/**
 * What each link held, by the link's path. It is `false` for a link found to lead elsewhere when a
 * compilation ends: what webpack saved can then come from either place.
 */
type Links = Record<string, string | false>

interface Saved {
  /**
   * What the cache version gets. It is empty until a link has moved.
   */
  readonly id: string
  readonly links: Links
}

interface Hook<Argument> {
  readonly tap: (name: string, run: (argument: Argument) => void) => void
}

/**
 * What webpack says of an import it resolved, and of a compilation: the files it went through,
 * links included.
 */
interface Resolved {
  readonly fileDependencies: Iterable<string>
}

interface LinkCompiler {
  readonly hooks: {
    readonly done: Hook<{ readonly compilation: Resolved }>
    readonly failed: Hook<unknown>
    readonly normalModuleFactory: Hook<{
      readonly hooks: { readonly afterResolve: Hook<Resolved> }
    }>
  }
}

/**
 * What a cache webpack saves to disk says of the place it is saved in.
 */
export interface CachePlace {
  readonly cacheDirectory?: string
  readonly cacheLocation?: string
  readonly name?: string
}

export interface SavedLinks {
  /**
   * What the version of the cache gets, or an empty text for nothing.
   */
  readonly id: string
  /**
   * The webpack plugin that keeps the list.
   */
  readonly plugin: { readonly apply: (compiler: LinkCompiler) => void }
}

const PLUGIN = 'NaveSavedLinks'

const IN_NODE_MODULES = /[\\/]node_modules[\\/]/u

const PACKAGE_FOLDER = /[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^\\/]+$/u

/**
 * What stands for where a package's link leads when that is a folder of `node_modules`.
 */
const INSTALLED = ''

/**
 * What is kept of the link at `file`, or `undefined` when there is none, or none to keep. In
 * `node_modules` only a package's own link is kept. While it leads to another folder of
 * `node_modules`, only that it does is kept, not where to, so an upgrade does not drop the cache.
 * Webpack notices most such moves itself: by the package's name and version, or, for a link below
 * `node_modules/.pnpm`, by the dates of the files. It misses one where those are the same, as when a
 * package is patched, while the old folder is still there.
 */
function linkText(file: string): string | undefined {
  return ignoringFailure((): string | undefined => {
    if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() !== true) return undefined
    if (!IN_NODE_MODULES.test(file)) return readlinkSync(file)
    if (!PACKAGE_FOLDER.test(file)) return undefined
    return IN_NODE_MODULES.test(realpathSync(file)) ? INSTALLED : readlinkSync(file)
  })
}

/**
 * Whether the link at `file` is as the list has it. A package's link that led to a folder of
 * `node_modules` may also be gone, or lead nowhere, as when pnpm removes the folder of a version no
 * longer used, with the links in it. Webpack sees by itself that nothing is there. The link stays on
 * the list, so one that comes back and leads out of `node_modules` still counts as moved.
 */
function isAsListed(file: string, text: string | false): boolean {
  return linkText(file) === text || (text === INSTALLED && !existsSync(file))
}

/**
 * The list in `file`, or `undefined` when there is none, or it cannot be read as one.
 */
function savedIn(file: string): Saved | undefined {
  return ignoringFailure(() => {
    const { id, links } = JSON.parse(readFileSync(file, 'utf8')) as Partial<Saved>
    const isList = typeof links === 'object' && links !== null && !Array.isArray(links)
    return typeof id === 'string' && isList ? { id, links } : undefined
  })
}

/**
 * Writes the list to `file`. Where that fails the build goes on.
 */
function save(file: string, saved: Saved): void {
  ignoringFailure(() => {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(saved))
  })
}

/**
 * The list to start from: the one in `file` while every link in it is as listed, and else an empty
 * one with a new id. With no list and no cache at `location`, nothing can be out of date.
 */
function startingFrom(file: string, location: string): Saved {
  const saved = savedIn(file)
  const isAsSaved =
    saved !== undefined && Object.entries(saved.links).every(([at, text]) => isAsListed(at, text))
  if (isAsSaved) return saved
  const isFirst = saved === undefined && !existsSync(location)
  const start = { id: isFirst ? '' : randomUUID(), links: {} }
  save(file, start)
  return start
}

/**
 * The links of `files` that are not in `links`, with what each holds. A file is looked at once: it
 * is then in `seen`.
 */
function newLinks(links: Links, seen: Set<string>, files: Iterable<string>): [string, string][] {
  const found: [string, string][] = []
  for (const file of files) {
    if (seen.has(file)) continue
    seen.add(file)
    if (Object.hasOwn(links, file)) continue
    const text = linkText(file)
    if (text !== undefined) found.push([file, text])
  }
  return found
}

/**
 * The links of `links` that lead elsewhere now.
 */
function movedLinks(links: Links): string[] {
  return Object.entries(links)
    .filter(([at, text]) => text !== false && !isAsListed(at, text))
    .map(([at]) => at)
}

/**
 * Where webpack saves the cache, or `undefined` when the cache does not say. The list is kept beside
 * it, so whoever deletes or restores the directory of the one does the same to the other.
 */
function locationOf({ cacheDirectory, cacheLocation, name }: CachePlace): string | undefined {
  if (cacheLocation !== undefined) return cacheLocation
  if (cacheDirectory === undefined || name === undefined) return undefined
  return path.join(cacheDirectory, name)
}

/**
 * The plugin that keeps `saved` up to date in `file`. Each hook is tapped by itself, so that a
 * compiler without one keeps what the others do.
 */
function savedLinksPlugin(file: string, { id, links }: Saved): SavedLinks['plugin'] {
  const seen = new Set<string>()
  let isUnsaved = false
  const keep = (changed: readonly (readonly [string, string | false])[]): void => {
    if (changed.length === 0) return
    Object.assign(links, Object.fromEntries(changed))
    isUnsaved = true
  }
  const note = ({ fileDependencies }: Resolved): void => {
    keep(newLinks(links, seen, fileDependencies))
  }
  // In `next dev` a compilation does not list what its imports were resolved through (webpack's
  // `module.unsafeCache`), so each import is asked as well.
  const noteImports = ({ hooks }: LinkCompiler): void => {
    hooks.normalModuleFactory.tap(PLUGIN, (factory) => {
      ignoringFailure(() => {
        factory.hooks.afterResolve.tap(PLUGIN, (resolved) => {
          ignoringFailure(() => note(resolved))
        })
      })
    })
  }
  const saveWhenDone = ({ hooks }: LinkCompiler): void => {
    hooks.done.tap(PLUGIN, ({ compilation }) => {
      ignoringFailure(() => note(compilation))
      keep(movedLinks(links).map((at) => [at, false]))
      if (isUnsaved) save(file, { id, links })
      isUnsaved = false
    })
  }
  // Webpack can save part of a compilation that ended early, and which links that part went through
  // is not known.
  const startAgainWhenFailed = ({ hooks }: LinkCompiler): void => {
    hooks.failed.tap(PLUGIN, () => save(file, { id: randomUUID(), links: {} }))
  }
  return {
    apply: (compiler) => {
      for (const tap of [noteImports, saveWhenDone, startAgainWhenFailed]) {
        ignoringFailure(() => tap(compiler))
      }
    },
  }
}

/**
 * What the version of `cache` gets for the links webpack went through when it saved it, and the
 * plugin that keeps their list, or `undefined` for a cache that does not say where it is saved.
 */
export function savedLinks(cache: CachePlace): SavedLinks | undefined {
  const location = locationOf(cache)
  if (location === undefined) return undefined
  const file = `${location}-nave-links.json`
  const saved = startingFrom(file, location)
  return { id: saved.id, plugin: savedLinksPlugin(file, saved) }
}
