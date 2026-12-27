/**
 * R1/R12/R14/R15-R18: `validate`, one of the two operations `@navecss/tokens/build` exports. It
 * reads the source it is given, one file or several stylesheets as one, and checks the names they
 * declare against the shipped core-contract manifest. `validate.ts` computes the missing names and
 * `validate-report.ts` renders the report; this module reads the files and decides the exit code.
 *
 * Every path read here is one the caller named, or one R9 allows: see `facade.ts`'s header, which
 * also says why nothing bounds the caller's own.
 */
import { existsSync, realpathSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { detectVersionSkew } from './core-version.ts'
import { UsageError } from './errors.ts'
import { readManifest } from './read-manifest.ts'
import { checkManifestFormatSupport, formatValidateReport } from './validate-report.ts'
import {
  computeMissing,
  detectSourceKind,
  splitMissingBySupply,
  type ValidateSourceKind,
} from './validate.ts'

export interface TokensValidateOptions {
  /**
   * A `.css` artifact or a DTCG `.json` source (R15), or a list of them. Several are checked as
   * one, so a name any of them declares is present, and each has to be a `.css` file. A file listed
   * twice counts once.
   */
  source: string | readonly string[]
}

export interface TokensValidateResult {
  /**
   * R4: `0` when nothing is missing and
   * every check ran. `1` on a merits failure (a missing name, an unrecognised format, a real
   * skew, or an unresolvable installed `@navecss/core`). `2` when its `package.json` could
   * not be read or parsed.
   */
  exitCode: 0 | 1 | 2
  /**
  The validator's rendered report, one line per array member.
   */
  output: string[]
}

/**
 * What tells two files apart: the kind the name gives and the real path. A symlink, or another
 * letter case on a disk that ignores case, is the same file, unless the two names give different
 * kinds: a `.css` symlink to a `.json` source leaves that source to be refused. A path with no real
 * path, such as a missing file or a dangling symlink, is compared as resolved.
 */
function identityOf(file: string): string {
  const kind = detectSourceKind(file)
  try {
    return `${kind}:${realpathSync.native(file)}`
  } catch {
    return `${kind}:${path.resolve(file)}`
  }
}

/**
 * The files to read, each once and spelled as it was first given.
 */
function distinctSources(source: string | readonly string[]): string[] {
  const byPath = new Map<string, string>()
  const given = typeof source === 'string' ? [source] : source
  for (const file of given) {
    const identity = identityOf(file)
    if (!byPath.has(identity)) byPath.set(identity, file)
  }
  if (byPath.size === 0) throw new UsageError('validate needs at least one source file.')
  return byPath.values().toArray()
}

/**
 * The one kind the files are, refusing by name a file that is not there or not of a kind `validate`
 * takes. Several files have to be stylesheets: a `.json` source is checked on the premise that
 * Nave's build adds the colours, which would hide the ones a stylesheet beside it forgot.
 */
function kindOf(sources: readonly string[]): ValidateSourceKind {
  let kind: ValidateSourceKind = 'css'
  for (const file of sources) {
    const detected = detectSourceKind(file)
    if (detected === undefined) {
      throw new UsageError(
        `"${file}" is neither a .css nor a .json file: validate reads the extension and never guesses the format.`,
      )
    }
    if (detected !== 'css' && sources.length > 1) {
      throw new UsageError(
        `"${file}" is not a .css file: validate checks several files together only when each is a stylesheet. Validate a .json source on its own.`,
      )
    }
    if (!existsSync(file)) throw new UsageError(`no file found at "${file}"`)
    // One file is left to fail on being read, with the message and exit code it always had.
    if (sources.length > 1 && !statSync(file).isFile()) {
      throw new UsageError(`"${file}" is not a regular file, so validate cannot read it.`)
    }
    kind = detected
  }
  return kind
}

/**
 * R1 (runs with no prior `build`)/R12/R14/R15-R18: validates `source` against the shipped
 * core-contract manifest, reading it from THIS package's own `dist/` (R14's third clause,
 * never a consumer's output directory). The four core-version resolution
 * outcomes are never collapsed — "not installed" and "unreadable by the mandated route" used
 * to share one `undefined`, silently skipping the skew check against an older core.
 */
export async function validate(options: TokensValidateOptions): Promise<TokensValidateResult> {
  const sources = distinctSources(options.source)
  const kind = kindOf(sources)

  const manifest = await readManifest()
  const missingByFile = await Promise.all(
    sources.map(async (file) =>
      computeMissing(manifest, kind, await readFile(file, 'utf8'), { path: file }),
    ),
  )
  const [missingFromFirst = [], ...missingFromOthers] = missingByFile
  // A name is declared by none of the files when each of them misses it.
  const notDeclared = missingFromFirst.filter((name) =>
    missingFromOthers.every((names) => names.includes(name)),
  )
  // A name the theming half emits unconditionally was never "missing" in
  // R4/AC-token-build-04's sense — only the genuinely-missing subset drives the exit code.
  const { missing, supplied } = splitMissingBySupply(kind, notDeclared)

  const { probe: coreProbe, skew: versionSkew } = await detectVersionSkew(manifest)
  const formatRefusal = checkManifestFormatSupport(manifest)

  const output = formatValidateReport(manifest, missing, versionSkew, {
    ...coreProbe,
    sources,
    supplied,
  })

  let exitCode: 0 | 1 | 2
  if (formatRefusal !== undefined) exitCode = 1
  else if (coreProbe.status === 'unreadable') exitCode = 2
  else if (versionSkew !== undefined || missing.length > 0 || coreProbe.status === 'unresolvable') {
    exitCode = 1
  } else exitCode = 0

  return { exitCode, output }
}
