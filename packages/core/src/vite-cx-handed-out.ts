/**
 * What a module of a package `keepFor` lists hands out of Nave's `cx` when it takes it through a
 * specifier of its own that resolves to the same file, such as a subpath import (`#cx`). The build
 * judges a take by `@navecss/core/cx` where it reads the module; one by another spelling it can
 * only tell apart once resolved, at the end of the build, by the file the take loads at run time:
 * what Node's `require()` loads for a `createRequire()` take, what Node's or Vite's resolution
 * gives for a `require()` call, and what Vite's gives for an `import`. Taken by a static `import`,
 * an `export ... from`, `require()`, `import x = require()`, `createRequire()` or a dynamic import
 * and used as calls only, it is the package's own call, which `keepFor` stands in for. Used any
 * other way, or re-exported, it hands `cx` out where the build cannot follow it, whatever the
 * application imports.
 */
import type { AstNode } from './vite-ast.ts'
import type { ScopeAnalysis } from './vite-scope.ts'
import type { Importer } from './vite-specifiers.ts'
import type { ModuleHost } from './vite-takes-host.ts'

import { childrenOf, nodeAt, nodesAt, pushAll, staticStringOf } from './vite-ast.ts'
import { CX_SOURCE } from './vite-collect.ts'
import { CX_ONLY } from './vite-cx-take-keys.ts'
import { isImportedCxHandedOut } from './vite-require-handed-out.ts'
import { requireCallsOf, type TakeKind } from './vite-require-takes.ts'
import { isUsedAsCallsOnly } from './vite-require-uses.ts'
import { analyze } from './vite-scope.ts'
import { parseOf } from './vite-takes-host.ts'

/**
 * The statements that take a module statically: an import, and a re-export from it.
 */
const STATIC_TAKES: ReadonlySet<string> = new Set([
  'ExportAllDeclaration',
  'ExportNamedDeclaration',
  'ImportDeclaration',
])

interface Take {
  readonly kind: TakeKind
  readonly node: AstNode
  readonly specifier: string
}

/**
 * Every dynamic import of `program` that writes a string, with that string.
 */
function dynamicImportsOf(program: AstNode): Take[] {
  const found: Take[] = []
  const stack: AstNode[] = [program]
  while (stack.length > 0) {
    const node = stack.pop()!
    const specifier =
      node.type === 'ImportExpression' ? staticStringOf(nodeAt(node, 'source')) : undefined
    if (specifier !== undefined) found.push({ kind: 'imported', node, specifier })
    pushAll(stack, childrenOf(node))
  }
  return found
}

/**
 * The declarations of `program` that import from a module or re-export one, with the module's
 * specifier.
 */
function staticTakesOf(program: AstNode): Take[] {
  return nodesAt(program, 'body').flatMap((node) => {
    if (!STATIC_TAKES.has(node.type)) return []
    const specifier = staticStringOf(nodeAt(node, 'source'))
    return specifier === undefined ? [] : [{ kind: 'imported', node, specifier }]
  })
}

/**
 * Whether the take is used other than as calls: a static one by the judgement prune makes of the
 * same take (`isImportedCxHandedOut`), so the two hosts agree on it.
 */
function isHandedOut(program: AstNode, analysis: ScopeAnalysis, take: Take): boolean {
  if (!STATIC_TAKES.has(take.node.type)) return !isUsedAsCallsOnly(analysis, take.node, CX_ONLY)
  return isImportedCxHandedOut(program, nodeAt(take.node, 'source')!.start)
}

/**
 * The specifiers other than `@navecss/core/cx` through which `importer` takes Nave's `cx` and uses
 * it other than as calls, each once, in the order written. `isCx` says whether a take of a
 * specifier, by its kind, loads the file. None when the module does not parse: the build read it
 * where it was transformed.
 */
export async function handedOutSpecifiers(
  host: ModuleHost,
  importer: Importer,
  isCx: (take: { readonly kind: TakeKind; readonly specifier: string }) => Promise<boolean>,
): Promise<string[]> {
  let program: AstNode
  try {
    program = parseOf(host, importer.code, importer.id) as AstNode
  } catch {
    return []
  }
  const analysis = analyze(program)
  const takes = [
    ...requireCallsOf(program),
    ...dynamicImportsOf(program),
    ...staticTakesOf(program),
  ]
    .filter(({ specifier }) => specifier !== CX_SOURCE)
    .toSorted((a, b) => a.node.start - b.node.start)
  const found = new Set<string>()
  // Resolving is cheaper than judging a static take, which walks the module again: only a take
  // that names Nave's `cx` is judged.
  for (const take of takes) {
    if (found.has(take.specifier) || !(await isCx(take))) continue
    if (isHandedOut(program, analysis, take)) found.add(take.specifier)
  }
  return [...found]
}
