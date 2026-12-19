/**
 * Which packages use Nave, as the check of a `createRequire()` take reads them, from their manifests
 * and never from a module. A package uses Nave when `keepFor` lists it, when its `package.json`
 * declares `@navecss/core` in `dependencies`, `peerDependencies` or `optionalDependencies`, or when
 * it declares there a package that uses Nave, each dependency found from the declaring package's
 * own directory, the real one behind a link, where a package manager lays them. A package of the
 * `@navecss/` scope is Nave's own, so it never counts and the walk does not enter it; that holds
 * only while `test/vite-used-atoms-create-require-scope.test.ts` is green, which fails when an
 * `@navecss/` package other than core publishes a module that takes `@navecss/core/cx`, or declares
 * a package outside the scope that uses Nave. A file
 * outside `node_modules` belongs to the nearest `package.json` above it that names itself, or to
 * the root package's, and every manifest with no name on the way up that declares a consumer field
 * is judged too. The build's own root package always uses Nave, whatever field declares core,
 * since the build running this plugin uses it. The answer for a package is kept by its name and
 * its real directory, so two names linking one directory are each judged by their own.
 */
import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'

import { isSamePath } from './vite-required-file.ts'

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
 * A package: its name (empty for a manifest with none), and the directory its manifest sits in when the build found it.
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
  host: Pick<typeof path, 'resolve' | 'sep'> = path,
): boolean {
  return isSamePath(first, second, host)
}

/**
 * The package a file outside `node_modules` belongs to, and the manifests with no name above the
 * file that declare a consumer field, which are judged with it.
 */
export interface Owner extends Named {
  readonly nameless: readonly Named[]
}

/**
 * The owner of a file no manifest that names itself reaches: the root package, or, when the build
 * has none, the nearest manifest with no name that declares a consumer field.
 */
async function rootOwnerOf(
  judge: Judge,
  rootDirectory: string | undefined,
  nameless: readonly Named[],
): Promise<Owner | undefined> {
  if (rootDirectory !== undefined) {
    const { name } = (await manifestIn(judge, rootDirectory)) ?? {}
    return { name: typeof name === 'string' ? name : '', directory: rootDirectory, nameless }
  }
  const [first, ...rest] = nameless
  return first && { ...first, nameless: rest }
}

/**
 * The package a file outside `node_modules` belongs to: the nearest `package.json` above it that
 * names itself, or the root package's. A manifest with no name on the way up that declares a
 * package in one of the consumer fields does not end the lookup: it is returned in `nameless`, to
 * be judged too. One that declares none, such as a `{"type":"module"}` in a `dist` folder, is a
 * folder's setting and is passed over. A file no such manifest reaches belongs to the root
 * package.
 */
export async function nearestPackageOf(judge: Judge, file: string): Promise<Owner | undefined> {
  const rootDirectory = await judge.rootDirectory()
  const nameless: Named[] = []
  let directory = path.dirname(file)
  for (;;) {
    const manifest = await manifestIn(judge, directory)
    if (manifest !== undefined) {
      const name = typeof manifest.name === 'string' ? manifest.name : ''
      const isRoot = rootDirectory !== undefined && isSameDirectory(directory, rootDirectory)
      if (name !== '' || isRoot) return { name, directory, nameless }
      if (declaredNames(manifest).length > 0) nameless.push({ name: '', directory })
    }
    const parent = path.dirname(directory)
    if (parent === directory) return rootOwnerOf(judge, rootDirectory, nameless)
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
    if (Object.hasOwn(judge.keepFor, next.name)) return true
    const { key, named } = await realOf(next)
    if (seen.has(key)) continue
    seen.add(key)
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
 * Whether the package uses Nave: the answer is read once per package and build, by its name and its
 * real directory, since `keepFor` lists a name and two names can link one directory.
 */
export async function isUsingNave(judge: Judge, named: Named): Promise<boolean> {
  const { key: directoryKey } = await realOf(named)
  const key = `${named.name}\0${directoryKey}`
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
