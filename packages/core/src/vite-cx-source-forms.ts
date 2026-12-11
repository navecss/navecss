/**
 * The problems a module makes by naming a `cx` source in a statement other than an import:
 * a re-export from it, and a dynamic import of it. A re-export from Nave's own module is refused
 * outside a module listed in `cxModules` (which `declaredExportProblems` judges whole), and a
 * re-export of a listed module's `cx` is refused everywhere, since the build follows one step.
 */
import type { AstNode } from './vite-ast.ts'
import type { Problem } from './vite-problems.ts'
import type { ScopeAnalysis } from './vite-scope.ts'

import {
  childrenOf,
  exportNameOf,
  isTypeOnly,
  nodeAt,
  pushAll,
  staticStringOf,
  stringAt,
  valueSpecifiersOf,
} from './vite-ast.ts'
import { CX_ONLY } from './vite-cx-take-keys.ts'
import { requireCallsOf } from './vite-require-takes.ts'
import { isUsedAsCallsOnly } from './vite-require-uses.ts'

export interface SourceFormOptions {
  /**
   * The specifiers that bind a `cx`: Nave's own module and the listed modules this one imports.
   */
  readonly cxSources: ReadonlySet<string>
  /**
   * The specifiers in `cxSources` that name a listed module.
   */
  readonly declaredSources?: ReadonlySet<string> | undefined
  /**
   * Whether the module is itself listed.
   */
  readonly isDeclared?: boolean | undefined
  /**
   * Whether the module belongs to a dependency.
   */
  readonly isDependency?: boolean | undefined
  /**
   * Whether the module belongs to a package `keepFor` lists.
   */
  readonly isStoodInFor?: boolean | undefined
}

const REEXPORT_TEXT =
  'a re-export of cx, which the build follows only from a module listed in cxModules.'
const SECOND_HOP_TEXT =
  'a re-export of the cx of a module listed in cxModules, which the build follows one step only.'
const DYNAMIC_IMPORT_TEXT =
  'a dynamic import of cx, which the build cannot follow. Import it at the top of the module.'
const REQUIRE_TEXT =
  'a require of cx used other than as calls, which the build cannot follow. Import it at the top of the module.'

/**
 * Whether an export-from statement exports `cx`: a star re-export always does, a named one when
 * a specifier takes the name `cx`.
 */
function isExportingCx(node: AstNode): boolean {
  if (node.type === 'ExportAllDeclaration') return true
  return valueSpecifiersOf(node).some((specifier) => {
    const local = nodeAt(specifier, 'local')
    return (local?.type === 'Identifier' ? stringAt(local, 'name') : staticStringOf(local)) === 'cx'
  })
}

/**
 * Whether an export-from statement gives `cx` out under a name other than `cx`: a namespace
 * (`export * as n`), or a specifier that takes `cx` and exports it under another name.
 */
function isExportingRenamed(node: AstNode): boolean {
  if (node.type === 'ExportAllDeclaration') return nodeAt(node, 'exported') !== undefined
  return valueSpecifiersOf(node).some(
    (specifier) =>
      exportNameOf(nodeAt(specifier, 'local')) === 'cx' &&
      exportNameOf(nodeAt(specifier, 'exported')) !== 'cx',
  )
}

/**
 * The names an export-from statement gives Nave's `cx` out under: `cx` for a star re-export
 * (which the module of `cx` exports under that name), the namespace's name for `export * as`, and
 * for a named one each name a specifier that takes `cx` exports it as.
 */
function exportedNamesOf(node: AstNode): string[] {
  if (node.type === 'ExportAllDeclaration') {
    return [exportNameOf(nodeAt(node, 'exported')) ?? 'cx']
  }
  return valueSpecifiersOf(node)
    .filter((specifier) => exportNameOf(nodeAt(specifier, 'local')) === 'cx')
    .flatMap((specifier) => exportNameOf(nodeAt(specifier, 'exported')) ?? [])
}

/**
 * The problem a re-export from a `cx` source makes, if it makes one.
 */
function reexportProblem(code: string, node: AstNode, isListed: boolean): Problem | undefined {
  if (isListed && !isExportingCx(node)) return undefined
  return {
    kind: 'reexport',
    offset: node.start,
    construct: code.slice(node.start, node.end),
    text: isListed ? SECOND_HOP_TEXT : REEXPORT_TEXT,
    isListable: !isListed,
    ...(!isListed && isExportingRenamed(node) && { isRenamed: true }),
    exportedAs: exportedNamesOf(node),
  }
}

/**
 * The problem a dynamic import of a `cx` source makes. A `cx` imported this way is bound to nothing
 * the build reads: in a dependency, the calls made through it are its own, and any other use of it
 * hands it out where the build cannot follow.
 */
function dynamicImportProblem(
  code: string,
  node: AstNode,
  options: SourceFormOptions,
  analysis: ScopeAnalysis,
): Problem {
  const isHandedOut = options.isDependency === true && !isUsedAsCallsOnly(analysis, node, CX_ONLY)
  return {
    kind: 'reference',
    offset: node.start,
    construct: code.slice(node.start, node.end),
    text: DYNAMIC_IMPORT_TEXT,
    ...(isHandedOut && { isUnboundHandOut: true }),
  }
}

/**
 * The problem a node that names a `cx` source makes, if it makes one.
 */
function sourceFormProblem(
  code: string,
  node: AstNode,
  options: SourceFormOptions,
  analysis: ScopeAnalysis,
): Problem | undefined {
  const source = staticStringOf(nodeAt(node, 'source'))
  if (source === undefined || !options.cxSources.has(source)) return undefined
  if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') {
    // A type-only re-export exports no value, and a listed module's exports are judged whole by
    // `declaredExportProblems`.
    if (isTypeOnly(node) || options.isDeclared === true) return undefined
    return reexportProblem(code, node, options.declaredSources?.has(source) === true)
  }
  return node.type === 'ImportExpression'
    ? dynamicImportProblem(code, node, options, analysis)
    : undefined
}

/**
 * The problems a CommonJS require of Nave's own `cx` makes in a package `keepFor` lists (a
 * `require()`, TypeScript's `import x = require()`, or a `createRequire()` result). One used as
 * calls only is the package's own call, which `keepFor` stands in for, and makes none. Any other
 * use hands `cx` out where the build cannot follow it, so it stays an error whatever the
 * application imports, as a dynamic import used that way does. Outside a listed package the
 * build-end check of the modules that import `cx` reports each require instead.
 */
function requireProblems(
  code: string,
  program: AstNode,
  options: SourceFormOptions,
  analysis: ScopeAnalysis,
): Problem[] {
  if (options.isStoodInFor !== true) return []
  const isNaveCx = (specifier: string): boolean =>
    options.cxSources.has(specifier) && options.declaredSources?.has(specifier) !== true
  return requireCallsOf(program)
    .filter(
      ({ node, specifier }) => isNaveCx(specifier) && !isUsedAsCallsOnly(analysis, node, CX_ONLY),
    )
    .map(({ node }) => ({
      kind: 'reference',
      offset: node.start,
      construct: code.slice(node.start, node.end),
      text: REQUIRE_TEXT,
      isUnboundHandOut: true,
    }))
}

/**
 * Re-exports straight from a `cx` source, dynamic imports of one, and, in a package `keepFor`
 * lists, CommonJS requires of Nave's own `cx` used other than as calls.
 */
export function sourceFormProblems(
  code: string,
  program: AstNode,
  options: SourceFormOptions,
  analysis: ScopeAnalysis,
): Problem[] {
  const problems: Problem[] = []
  const stack: AstNode[] = [program]
  while (stack.length > 0) {
    const node = stack.pop()!
    const problem = sourceFormProblem(code, node, options, analysis)
    if (problem) problems.push(problem)
    pushAll(stack, childrenOf(node))
  }
  return [...problems, ...requireProblems(code, program, options, analysis)]
}
