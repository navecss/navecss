/**
 * What a module of a package `keepFor` lists hands out of Nave's `cx` when it takes it through a
 * specifier of its own that resolves to the same file, such as a subpath import (`#cx`). The build
 * judges a take by `@navecss/core/cx` where it reads the module; one by another spelling it can
 * only tell apart once resolved, at the end of the build. Taken by `require()`, `import x =
 * require()`, `createRequire()` or a dynamic import and used as calls only, it is the package's own
 * call, which `keepFor` stands in for. Used any other way, it hands `cx` out where the build cannot
 * follow it, whatever the application imports.
 */
import type { AstNode } from './vite-ast.ts'
import type { Importer } from './vite-specifiers.ts'
import type { ModuleHost } from './vite-takes-host.ts'

import { childrenOf, nodeAt, pushAll, staticStringOf } from './vite-ast.ts'
import { CX_SOURCE } from './vite-collect.ts'
import { CX_ONLY } from './vite-cx-take-keys.ts'
import { requireCallsOf } from './vite-require-takes.ts'
import { isUsedAsCallsOnly } from './vite-require-uses.ts'
import { analyze } from './vite-scope.ts'
import { parseOf } from './vite-takes-host.ts'

interface Take {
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
    if (specifier !== undefined) found.push({ node, specifier })
    pushAll(stack, childrenOf(node))
  }
  return found
}

/**
 * The specifiers other than `@navecss/core/cx` through which `importer` takes Nave's `cx` and uses
 * it other than as calls, each once, in the order written. `isCx` says whether a specifier resolves
 * to the file. None when the module does not parse: the build read it where it was transformed.
 */
export async function handedOutSpecifiers(
  host: ModuleHost,
  importer: Importer,
  isCx: (specifier: string) => Promise<boolean>,
): Promise<string[]> {
  let program: AstNode
  try {
    program = parseOf(host, importer.code, importer.id) as AstNode
  } catch {
    return []
  }
  const analysis = analyze(program)
  const takes = [...requireCallsOf(program), ...dynamicImportsOf(program)]
    .filter(({ specifier }) => specifier !== CX_SOURCE)
    .filter(({ node }) => !isUsedAsCallsOnly(analysis, node, CX_ONLY))
    .toSorted((a, b) => a.node.start - b.node.start)
  const found = new Set<string>()
  for (const { specifier } of takes) {
    if (!found.has(specifier) && (await isCx(specifier))) found.add(specifier)
  }
  return [...found]
}
