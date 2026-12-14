/**
 * Which packages use Nave, as the check of a `createRequire()` take reads them, from their manifests
 * and never from a module. A package uses Nave when `keepFor` lists it, when its `package.json`
 * declares `@navecss/core` in `dependencies`, `peerDependencies` or `optionalDependencies`, or when
 * it declares there a package that uses Nave, each dependency found from the declaring package's
 * own directory, the real one behind a link, where a package manager lays them. A package of the
 * `@navecss/` scope is Nave's own, so it never counts and the walk does not enter it. A file
 * outside `node_modules` is judged by the nearest `package.json` above it that names itself or
 * declares a consumer field, and the build's own root package always uses Nave, whatever field
 * declares core, since the build running this plugin uses it.
 */
import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'

/**
 * A package's manifest, as far as this check reads it.
 */
interface Manifest {
  readonly name?: unknown
  readonly dependencies?: unknown
  readonly peerDependencies?: unknown
  readonly optionalDependencies?: unknown
}

/**
 * A package: its name, and the directory its manifest sits in when the build found it.
 */
export interface Named {
  readonly name: string
  readonly directory: string | undefined
}

/**
 * What one build has read: the manifests by directory, the answer for each package asked about, and
 * the directory of the build's own root package, found when first asked for.
 */
export interface Judge {
  readonly answers: Map<string, Promise<boolean>>
  readonly keepFor: Readonly<Record<string, unknown>>
  readonly manifests: Map<string, Promise<Manifest | undefined>>
  readonly rootDirectory: () => Promise<string | undefined>
}

/**
 * What reading a manifest needs of the judge: the manifests already read.
 */
type Read = Pick<Judge, 'manifests'>

const DEPENDENCY_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies'] as const
const CORE = '@navecss/core'

/**
 * The manifest in `directory`, or `undefined` when it has none that parses.
 */
async function readManifest(directory: string): Promise<Manifest | undefined> {
  try {
    return JSON.parse(await readFile(path.join(directory, 'package.json'), 'utf8')) as Manifest
  } catch {
    return undefined
  }
}

/**
 * The manifest in `directory`, read once, or `undefined` when it has none that parses.
 */
function manifestIn(judge: Read, directory: string): Promise<Manifest | undefined> {
  const known = judge.manifests.get(directory)
  if (known) return known
  const read = readManifest(directory)
  judge.manifests.set(directory, read)
  return read
}

/**
 * The directory of the package named `name` as Node finds it from `from`: the first
 * `node_modules/<name>` holding a manifest, walking up. A package linked into `node_modules` (a
 * workspace package) is found through its link.
 */
export async function installedDirectoryOf(
  judge: Read,
  name: string,
  from: string,
): Promise<string | undefined> {
  let directory = from
  for (;;) {
    const candidate = path.join(directory, 'node_modules', name)
    if ((await manifestIn(judge, candidate)) !== undefined) return candidate
    const parent = path.dirname(directory)
    if (parent === directory) return undefined
    directory = parent
  }
}

/**
 * The directory of the nearest `package.json` at or above `from`.
 */
async function nearestManifestDirectory(judge: Read, from: string): Promise<string | undefined> {
  let directory = from
  for (;;) {
    if ((await manifestIn(judge, directory)) !== undefined) return directory
    const parent = path.dirname(directory)
    if (parent === directory) return undefined
    directory = parent
  }
}

/**
 * The state of one build's judgements: `keepFor`, and the root package, which is the nearest
 * `package.json` at or above `root`, read when a take first asks for it.
 */
export function judgeOf(keepFor: Readonly<Record<string, unknown>>, root: string): Judge {
  const manifests = new Map<string, Promise<Manifest | undefined>>()
  let rootDirectory: Promise<string | undefined> | undefined
  return {
    answers: new Map(),
    keepFor,
    manifests,
    rootDirectory: () => (rootDirectory ??= nearestManifestDirectory({ manifests }, root)),
  }
}

/**
 * Whether two directories are the same one, however their separators are written, whatever the
 * case of a drive letter, and whether or not either is resolved: Vite gives its root with forward
 * slashes, Node's resolution gives a file's path with the platform's own. `host` is the path
 * module to resolve with.
 */
export function isSameDirectory(
  first: string,
  second: string,
  host: Pick<typeof path, 'resolve'> = path,
): boolean {
  const keyOf = (directory: string): string =>
    host
      .resolve(directory)
      .replaceAll('\\', '/')
      .replace(/^[a-z]:/u, (drive) => drive.toUpperCase())
  return keyOf(first) === keyOf(second)
}

/**
 * Whether a manifest with no name still stands for its package: it is the root package's, or it
 * declares a package in one of the consumer fields. One that does neither, such as a
 * `{"type":"module"}` in a `dist` folder, is a folder's setting and not a package.
 */
function isPackageWithoutName(manifest: Manifest, isRoot: boolean): boolean {
  return isRoot || declaredNames(manifest).length > 0
}

/**
 * The package a file outside `node_modules` belongs to: the nearest `package.json` above it that
 * names itself, or, with no name, is the root package's or declares a consumer field.
 */
export async function nearestPackageOf(judge: Judge, file: string): Promise<Named | undefined> {
  const rootDirectory = await judge.rootDirectory()
  let directory = path.dirname(file)
  for (;;) {
    const manifest = await manifestIn(judge, directory)
    const name = typeof manifest?.name === 'string' ? manifest.name : ''
    const isRoot = rootDirectory !== undefined && isSameDirectory(directory, rootDirectory)
    if (manifest !== undefined && (name !== '' || isPackageWithoutName(manifest, isRoot))) {
      return { name, directory }
    }
    const parent = path.dirname(directory)
    if (parent === directory) return undefined
    directory = parent
  }
}

/**
 * The names a manifest declares in the consumer fields.
 */
function declaredNames(manifest: Manifest | undefined): string[] {
  return DEPENDENCY_FIELDS.flatMap((field) => {
    const declared = manifest?.[field]
    return typeof declared === 'object' && declared !== null ? Object.keys(declared) : []
  })
}

/**
 * The packages `package` declares, each found from its own directory.
 */
async function declaredPackages(judge: Judge, manifest: Manifest, from: string): Promise<Named[]> {
  const found: Named[] = []
  for (const name of declaredNames(manifest)) {
    if (name !== CORE)
      found.push({ name, directory: await installedDirectoryOf(judge, name, from) })
  }
  return found
}

/**
 * The real directory behind `directory`, which is where Node finds a package's own dependencies
 * (a package linked into `node_modules` has its dependencies beside its real directory, not beside
 * the link), or `directory` itself when it cannot be resolved.
 */
async function realDirectoryOf(directory: string): Promise<string> {
  try {
    return await realpath(directory)
  } catch {
    return directory
  }
}

/**
 * The package `named` with its directory made the real one, and the key its answer is kept under.
 */
async function realOf(named: Named): Promise<{ readonly key: string; readonly named: Named }> {
  const directory =
    named.directory === undefined ? undefined : await realDirectoryOf(named.directory)
  return { key: directory ?? `\0${named.name}`, named: { name: named.name, directory } }
}

/**
 * Whether the package `start` uses Nave, walking the packages it declares, each visited once.
 */
async function isReachingNave(judge: Judge, start: Named): Promise<boolean> {
  const seen = new Set<string>()
  const pending = [start]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (next.name.startsWith('@navecss/')) continue
    const { key, named } = await realOf(next)
    if (seen.has(key)) continue
    seen.add(key)
    if (Object.hasOwn(judge.keepFor, named.name)) return true
    const { directory } = named
    if (directory === undefined) continue
    const manifest = await manifestIn(judge, directory)
    if (manifest === undefined) continue
    if (declaredNames(manifest).includes(CORE)) return true
    pending.push(...(await declaredPackages(judge, manifest, directory)))
  }
  return false
}

/**
 * Whether the package uses Nave: the answer is read once per package and build, by its real
 * directory.
 */
export async function isUsingNave(judge: Judge, named: Named): Promise<boolean> {
  const { key } = await realOf(named)
  const known = judge.answers.get(key)
  if (known) return known
  const answer = isReachingNave(judge, named)
  judge.answers.set(key, answer)
  return answer
}

/**
 * Whether the package is the build's own root package.
 */
export async function isRootPackage(judge: Judge, named: Named): Promise<boolean> {
  const rootDirectory = await judge.rootDirectory()
  return (
    named.directory !== undefined &&
    rootDirectory !== undefined &&
    isSameDirectory(named.directory, rootDirectory)
  )
}
