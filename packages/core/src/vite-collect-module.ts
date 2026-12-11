/**
 * One module through the post-order half: parse it, read it, place what it found in the authored
 * file, and record it for the environment that transformed it.
 */
import { readFile } from 'node:fs/promises'

import type { AstNode } from './vite-ast.ts'
import type { ModuleReading, ReadOptions } from './vite-collect.ts'
import type { Problem } from './vite-problems.ts'
import type { Edit } from './vite-rewrite-edit.ts'
import type { ModuleRecord, Position } from './vite-state.ts'
import type { TransformContext } from './vite-types.ts'
import type { LocatedProblem } from './vite-used-report.ts'
import type { UsedContext } from './vite-used.ts'

import { CX_SOURCE, readModule } from './vite-collect.ts'
import { filePathOf } from './vite-css-id.ts'
import { recordWithoutCalls } from './vite-css-module-record.ts'
import { type DeclaredModules, declaredModulesFor, isAboutListed } from './vite-cx-modules.ts'
import { declaredReadingOf } from './vite-cx-reading.ts'
import { keepMap } from './vite-dev-keep.ts'
import { isDependencyId } from './vite-module-id.ts'
import { moduleLabel, packageNameOf } from './vite-module-kind.ts'
import { isSerialisedStylesheet } from './vite-serialised-css.ts'
import { setupExposuresFor } from './vite-setup-link.ts'
import { combinedMapOf, placerFor } from './vite-source-map.ts'
import { moduleKey } from './vite-state.ts'
import { isListed, NOT_PARSED, TOO_DEEP, unreadableRecord } from './vite-unread-record.ts'
import { LINE_UNKNOWN_UNMAPPED, LINE_UNKNOWN_WITHOUT_MAP } from './vite-used-report.ts'
import { ownAtomNames } from './vite-used.ts'

/**
 * An import or export-from whose specifier is written with an escape: `'@navecss\u002Fcore/cx'`
 * is the specifier `@navecss/core/cx`, which a search of the text for it cannot find. (Each
 * character class excludes the backslash and the quote, so the match is one pass.)
 */
const ESCAPED_SPECIFIER = /(?:\bfrom|\bimport)[\s(]*(?:'[^'\\\n]*\\|"[^"\\\n]*\\|`[^`\\\n]*\\)/

/**
 * Whether the text could name an atom at all: it imports from `cx` (as written, or with an escape
 * in the specifier), it holds `nave-` or a character reference (`&#`, which a JSX attribute can
 * spell a class with), or it is a Vue template reading its component's bindings off `$setup`; a
 * module that is only a stylesheet a host serialised into JavaScript does not.
 */
export function isMentioningAtoms(code: string): boolean {
  if (code.includes(CX_SOURCE) || ESCAPED_SPECIFIER.test(code)) return true
  if (isSerialisedStylesheet(code)) return false
  return ['nave-', '&#', '$setup', 'vue&type='].some((mention) => code.includes(mention))
}

/**
 * What a module found, and, in a build, the edits that turn its calls into the strings they return.
 */
export interface RecordedModule extends ModuleRecord {
  readonly edits?: readonly Edit[]
}

interface Placing {
  readonly code: string
  readonly id: string
  readonly file: string
  readonly pkg: string | undefined
  readonly place: (offset: number) => { column: number; line: number } | undefined
  /**
   * The sentence that ends a problem line the source map does not lead to.
   */
  readonly unknownLine: string
}

/**
 * The line and column of a problem that has no position: nothing the report prints.
 */
const NO_PLACE = { line: 0, column: 0 }

/**
 * Whether the module `id` is an inline script of an HTML file: no setting leads back from it.
 */
function isInlineScript(id: string): boolean {
  return /[?&]html-proxy\b/.test(id)
}

/**
 * The sentence that ends a problem line with no position: a build that asks for no source map is
 * told what asking for one can do, and any other module whose map does not reach the position,
 * an inline script of an HTML file included, is told so.
 */
function lineUnknownNote(context: UsedContext, id: string): string {
  const isBuildWithoutMaps = context.command === 'build' && !context.buildSourcemap
  return isBuildWithoutMaps && !isInlineScript(id)
    ? LINE_UNKNOWN_WITHOUT_MAP
    : LINE_UNKNOWN_UNMAPPED
}

/**
 * The problems of a reading, placed in the authored file.
 */
function locate(problems: readonly Problem[], placing: Placing): LocatedProblem[] {
  return problems.map((problem) => {
    const place = placing.place(problem.offset)
    const where = place ?? { ...NO_PLACE, unknownLine: placing.unknownLine }
    return { ...problem, file: placing.file, pkg: placing.pkg, moduleId: placing.id, ...where }
  })
}

/**
 * The calls of `cx.dynamic()`, placed and quoted.
 */
function locateDynamic(reading: ModuleReading, placing: Placing): Position[] {
  return reading.dynamicCalls.map(({ offset, construct }) => {
    const place = placing.place(offset)
    return {
      file: placing.file,
      construct,
      ...(place ?? { ...NO_PLACE, unknownLine: placing.unknownLine }),
    }
  })
}

const COMPILED_LANGS: ReadonlyMap<string, 'jsx' | 'ts' | 'tsx'> = new Map([
  ['jsx', 'jsx'],
  ['ts', 'ts'],
  ['tsx', 'tsx'],
])

/**
 * The parse of `code`, or `undefined` for a module the host cannot parse.
 */
function parseOrUndefined(
  ctx: TransformContext,
  code: string,
  moduleType: string | undefined,
): AstNode | undefined {
  try {
    // A module the host has not compiled to JavaScript is parsed as the language its type names.
    const lang = moduleType === undefined ? undefined : COMPILED_LANGS.get(moduleType)
    return ctx.parse(code, lang && { lang }) as AstNode
  } catch {
    return undefined
  }
}

/**
 * The text of the file `id` names as it is on disk, or `undefined` for a module with no file.
 */
async function authoredTextOf(id: string): Promise<string | undefined> {
  try {
    return await readFile(filePathOf(id), 'utf8')
  } catch {
    return undefined
  }
}

/**
 * What a module found, placed in the authored file and ready to keep.
 */
async function recordOf(
  context: UsedContext,
  ctx: TransformContext,
  input: { readonly code: string; readonly id: string; readonly pkg: string | undefined },
  reading: ModuleReading,
): Promise<RecordedModule> {
  const { code, id, pkg } = input
  const hasPlaces = reading.problems.length + reading.dynamicCalls.length > 0
  const map = hasPlaces ? combinedMapOf(ctx) : undefined
  const authored = map ? await authoredTextOf(id) : undefined
  const placing: Placing = {
    code,
    id,
    file: moduleLabel(context.root, id),
    pkg,
    place: placerFor(code, map, authored),
    unknownLine: lineUnknownNote(context, id),
  }
  const isStandingIn = isListed(context, pkg)
  return {
    atoms: new Set([...reading.atoms, ...reading.classes]),
    problems: isStandingIn ? [] : locate(reading.problems, placing),
    suppressed: isStandingIn ? locate(reading.problems, placing) : [],
    dynamicCalls: locateDynamic(reading, placing),
    pkg,
    file: placing.file,
    ...(reading.edits.length > 0 && { edits: reading.edits }),
  }
}

/**
 * The reading of a parsed module, or `undefined` when its nesting is deeper than the reader's
 * own stack allows.
 */
function readOrUndefined(
  code: string,
  program: AstNode,
  options: ReadOptions,
): ModuleReading | undefined {
  try {
    return readModule(code, program, options)
  } catch (error) {
    if (error instanceof RangeError) return undefined
    throw error
  }
}

interface Parsed {
  readonly code: string
  readonly id: string
  readonly pkg: string | undefined
  readonly program: AstNode
  /**
   * The modules `cxModules` lists, when it lists any.
   */
  readonly declared: DeclaredModules | undefined
}

/**
 * Reads a parsed module and records what it found, remembering what a component script exposed.
 */
async function recordParsed(
  context: UsedContext,
  ctx: TransformContext,
  input: Parsed,
  key: string,
): Promise<RecordedModule> {
  const { code, id, pkg, program, declared } = input
  const { declaredSources, isDeclared, onlyVia } = await declaredReadingOf(context, ctx, declared, {
    environment: ctx.environment?.name ?? 'client',
    module: { code, id, program },
  })
  const reading = readOrUndefined(code, program, {
    cxSources: new Set([CX_SOURCE, ...declaredSources]),
    declaredSources,
    isDeclared,
    ownAtoms: await ownAtomNames(context, (file) => {
      ctx.addWatchFile(file)
    }),
    isDependency: isDependencyId(id),
    isStoodInFor: isListed(context, pkg),
    isVueScript: /\.vue(?:$|\?)/.test(id),
    setup: await setupExposuresFor(context, ctx, { program, code, id }),
    // A build turns each call into the string it returns; the dev server keeps the functions.
    ...(context.command === 'build' && { rewrite: { keep: keepMap(context.kept) } }),
  })
  if (!reading) {
    context.state.exposures.delete(key)
    return unreadableRecord(context, { code, id, pkg }, TOO_DEEP)
  }
  // What a script exposed before an edit is not what it exposes now.
  if (reading.exposes.size > 0) context.state.exposures.set(key, reading.exposes)
  else context.state.exposures.delete(key)
  if (pkg !== undefined && reading.usesCx) context.state.packages.add(pkg)
  const record = await recordOf(context, ctx, { code, id, pkg }, reading)
  return onlyVia === undefined ? record : { ...record, onlyVia }
}

/**
 * Reads the `module` (its text, its id, and its module type when the host says) as the
 * environment `environment` transformed it, and records what it found. Returns the record, or
 * `undefined` when the module names no atom at all. A module that does name one and cannot be
 * parsed is recorded as a problem, never skipped: its calls would ship with no rule and nothing
 * would say so.
 */
export async function recordModule(
  context: UsedContext,
  ctx: TransformContext,
  module: { readonly code: string; readonly id: string; readonly moduleType?: string | undefined },
): Promise<RecordedModule | undefined> {
  const { code, id, moduleType } = module
  const environment = ctx.environment?.name ?? 'client'
  const key = moduleKey(environment, id)
  const declared = await declaredModulesFor(context, ctx, environment)
  if (!isMentioningAtoms(code) && !isAboutListed({ code, id }, declared)) {
    // A module that no longer mentions atoms leaves nothing of its last read.
    context.state.modules.delete(key)
    return undefined
  }
  const isDependency = isDependencyId(id)
  const pkg = isDependency ? await packageNameOf(filePathOf(id), context.packageNames) : undefined
  const unparsed = recordWithoutCalls(context, ctx, { code, id, moduleType, pkg })
  if (unparsed) {
    context.state.exposures.delete(key)
    context.state.modules.set(key, unparsed)
    return unparsed
  }
  const program = parseOrUndefined(ctx, code, moduleType)
  const record = program
    ? await recordParsed(context, ctx, { code, id, pkg, program, declared }, key)
    : unreadableRecord(context, { code, id, pkg }, NOT_PARSED)
  if (!program) context.state.exposures.delete(key)
  context.state.modules.set(key, record)
  return record
}
