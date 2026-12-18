/**
 * What a module takes from another by CommonJS: a `require()` call, a call of a name bound to
 * `createRequire()`'s result (`createRequire` called by its own name, by the name an import of it
 * from `node:module` or `module` gives it, or as a member such as `module.createRequire()`) or of
 * such a call itself, and TypeScript's `import x = require()`, each with a string. The build reads
 * none of these as a take of names, so each counts as taking the module whole, beside whatever the
 * same file imports from it. The forms a dependency writes at the top of a module to pass another
 * module's exports on are read instead, as forwards:
 * `module.exports = require(...)`, which gives out every export of the module required;
 * `exports.b = require(...).a` (or `module.exports.b`), which gives out the export `a` under the
 * name `b`; and the two TypeScript emits for an ES module compiled to CommonJS, a getter
 * `Object.defineProperty(exports, 'b', { get: function () { return x.a } })` over `var x = require(...)`
 * when every use of `x` is such a getter, and `__exportStar(require(...), exports)`, its own helper
 * or `tslib`'s, which gives out every export but `default`. A CommonJS module's default import is
 * its exports object, so a forward also gives out `default`, unless the module marks itself
 * `__esModule`, whose default import is its `default` export instead. Other emits (esbuild's
 * `__export` and `__reExport`, Babel's `Object.keys(...).forEach` for `export *`) are not read as
 * forwards: the require counts as taking the module whole. A dependency's require that is neither
 * a forward nor used as calls only (`isUsedAsCallsOnly`) is held, since the build cannot tell where
 * what it takes goes.
 */
import type { AstNode } from './vite-ast.ts'
import type { CxNames } from './vite-cx-take-keys.ts'
import type { Taken } from './vite-cx-takes.ts'
import type { ScopeAnalysis } from './vite-scope.ts'

import { childrenOf, nodeAt, nodesAt, pushAll, staticStringOf, unwrapped } from './vite-ast.ts'
import { boundForwardsOf, starForwardOf } from './vite-commonjs-emits.ts'
import {
  definePropertyOf,
  exportsMemberOf,
  type Forward,
  type ForwardInput,
  isExportsObject,
  isModuleExports,
  memberOf,
} from './vite-commonjs-exports.ts'
import {
  createRequireNamesIn,
  isCreateRequireCall,
  type RequireNames,
} from './vite-create-require.ts'
import { isCxName } from './vite-cx-take-keys.ts'
import { isUsedAsCallsOnly } from './vite-require-uses.ts'
import { analyze } from './vite-scope.ts'

/**
 * A take the build cannot read: the module whole.
 */
const WHOLE: Taken = { shape: 'unreadable', names: [] }

/**
 * A dependency's require of `specifier` that the build reads neither as a forward nor as calls
 * only: the module whole, held.
 */
function held(specifier: string): Taken {
  return {
    ...WHOLE,
    isHeld: true,
    form: `requires ${specifier} and uses what it returns where the build cannot follow it`,
  }
}

/**
 * Every node of `program`.
 */
function nodesIn(program: AstNode): AstNode[] {
  const found: AstNode[] = []
  const stack: AstNode[] = [program]
  while (stack.length > 0) {
    const node = stack.pop()!
    found.push(node)
    pushAll(stack, childrenOf(node))
  }
  return found
}

/**
 * The specifier TypeScript's `import x = require()` writes; none for `import type x = require()`,
 * which emits nothing.
 */
function equalsSpecifierOf(node: AstNode): string | undefined {
  const reference = nodeAt(node, 'moduleReference')
  if (node.importKind === 'type' || reference?.type !== 'TSExternalModuleReference') {
    return undefined
  }
  return staticStringOf(nodeAt(reference, 'expression'))
}

/**
 * Whether a callee is a `require` function, under any parenthesis or type assertion: a name in
 * `requireNames`, or a `createRequire()` call.
 */
function isRequireCallee(written: AstNode | undefined, names: RequireNames): boolean {
  const callee = unwrapped(written)
  if (callee?.type === 'Identifier') return names.requires.has(callee.name as string)
  return isCreateRequireCall(callee, names.creators)
}

/**
 * The specifier a CommonJS require writes, when `node` is one with a string.
 */
function requiredBy(node: AstNode, names: RequireNames): string | undefined {
  if (node.type === 'TSImportEqualsDeclaration') return equalsSpecifierOf(node)
  if (node.type !== 'CallExpression') return undefined
  const args = nodesAt(node, 'arguments')
  const isRequire = isRequireCallee(nodeAt(node, 'callee'), names)
  return isRequire && args.length === 1 ? staticStringOf(args[0]) : undefined
}

/**
 * How a module takes another at run time, which decides the file it loads: `imported` is a static
 * or dynamic `import` or an `export ... from`, which Vite bundles and resolves under the `import`
 * conditions; `required` is a `require()` call, which Node loads under the `require` ones, and
 * which a bundler may resolve instead; `created` is a call through `createRequire()`, which Vite
 * leaves alone and Node alone resolves.
 */
export type TakeKind = 'created' | 'imported' | 'required'

/**
 * A CommonJS require of a module: where it is written, the specifier, and how it takes the module.
 */
export interface RequireCall {
  readonly node: AstNode
  readonly specifier: string
  readonly kind: 'created' | 'required'
}

/**
 * Whether the call `node` is made through `createRequire()`: by a name bound to its result, or by
 * the call itself.
 */
function isCreatedCall(node: AstNode, created: RequireNames): boolean {
  const callee = unwrapped(nodeAt(node, 'callee'))
  if (callee?.type === 'Identifier') return created.requires.has(callee.name as string)
  return isCreateRequireCall(callee, created.creators)
}

/**
 * Every CommonJS require of `program` that writes a string, with that string.
 */
export function requireCallsOf(program: AstNode): RequireCall[] {
  const nodes = nodesIn(program)
  const created = createRequireNamesIn(nodes)
  const names = { ...created, requires: new Set(['require', ...created.requires]) }
  return nodes.flatMap((node) => {
    const specifier = requiredBy(node, names)
    if (specifier === undefined) return []
    const kind =
      node.type === 'CallExpression' && isCreatedCall(node, created) ? 'created' : 'required'
    return [{ node, specifier, kind }]
  })
}

/**
 * Every specifier `program` requires through `createRequire()`, each once: by a call of a name bound
 * to its result, or of the call itself. Vite leaves a module required this way out of the graph.
 */
export function createRequireSpecifiersIn(program: AstNode): string[] {
  const nodes = nodesIn(program)
  const names = createRequireNamesIn(nodes)
  const specifiers = nodes.flatMap((node) => {
    const specifier = node.type === 'CallExpression' ? requiredBy(node, names) : undefined
    return specifier === undefined ? [] : [specifier]
  })
  return [...new Set(specifiers)]
}

/**
 * Every specifier `program` requires by CommonJS, each once.
 */
export function requireSpecifiersIn(program: AstNode): string[] {
  return [...new Set(requireCallsOf(program).map(({ specifier }) => specifier))]
}

/**
 * The two sides of a top-level `left = right` statement.
 */
function assignmentOf(
  statement: AstNode,
): { left: AstNode | undefined; right: AstNode | undefined } | undefined {
  if (statement.type !== 'ExpressionStatement') return undefined
  const expression = nodeAt(statement, 'expression')
  if (expression?.type !== 'AssignmentExpression' || expression.operator !== '=') return undefined
  return { left: nodeAt(expression, 'left'), right: nodeAt(expression, 'right') }
}

/**
 * The forward `module.exports = require(...)` writes: every export of the module required.
 */
function wholeForwardOf(
  left: AstNode | undefined,
  right: AstNode | undefined,
  input: ForwardInput,
): Forward | undefined {
  if (right === undefined || !input.requires.has(right) || !isModuleExports(left)) return undefined
  const given = input.names === undefined ? [] : input.names.values().toArray()
  return { given, require: right, takes: [{ shape: 'star', names: [], isForward: true }] }
}

/**
 * The forward `exports.b = require(...).a` writes: the export `a` under the name `b`.
 */
function memberForwardOf(
  left: AstNode | undefined,
  right: AstNode | undefined,
  input: ForwardInput,
): Forward | undefined {
  const as = exportsMemberOf(left)
  const member = memberOf(right)
  if (as === undefined || !member || !input.requires.has(member.object)) return undefined
  if (!isCxName(input.names, member.name)) return undefined
  const taken: Taken = { shape: 'names', names: [member.name], isPassedOn: true, isForward: true }
  return { given: [as], require: member.object, takes: [taken] }
}

/**
 * The forward a top-level statement writes, when it is one, the require being one of `requires`.
 */
function forwardOf(statement: AstNode, input: ForwardInput): Forward | undefined {
  const assignment = assignmentOf(statement)
  if (!assignment) return starForwardOf(statement, input)
  const { left, right } = assignment
  return wholeForwardOf(left, right, input) ?? memberForwardOf(left, right, input)
}

/**
 * Whether a statement writes the `__esModule` marker on the exports object: `exports.__esModule =`
 * (or `module.exports.__esModule =`), or `Object.defineProperty(exports, '__esModule', ...)`.
 */
function isMarkerWrite(statement: AstNode): boolean {
  const assignment = assignmentOf(statement)
  if (assignment) return exportsMemberOf(assignment.left) === '__esModule'
  const define = definePropertyOf(statement)
  return define !== undefined && isExportsObject(define.target) && define.as === '__esModule'
}

/**
 * Whether the module marks itself an ES module compiled to CommonJS, at its top level, whose
 * default import is its `default` export rather than its exports object.
 */
function isMarkedEsModule(program: AstNode): boolean {
  return nodesAt(program, 'body').some((statement) => isMarkerWrite(statement))
}

/**
 * Every forward `program` writes over the requires `input` names.
 */
function forwardsIn(program: AstNode, input: ForwardInput): Forward[] {
  const written = nodesAt(program, 'body').flatMap((statement) => {
    const forward = forwardOf(statement, input)
    return forward ? [forward] : []
  })
  return [...written, ...boundForwardsOf(program, input)]
}

/**
 * What `program` takes by CommonJS from a module that exports `cx` under `names`, `reaches` being
 * the specifiers it requires that resolve to that module. A require counts as taking the module
 * whole, unless `readsForwards` is set and it is one of the forwards, which `given` then names
 * the exports of.
 */
export function requireTakesIn(
  program: AstNode,
  input: {
    readonly names: CxNames
    readonly reaches: ReadonlySet<string>
    readonly readsForwards: boolean
  },
): { given: string[]; takes: Taken[] } {
  const requires = requireCallsOf(program).filter(({ specifier }) => input.reaches.has(specifier))
  if (requires.length === 0) return { given: [], takes: [] }
  let analysis: ScopeAnalysis | undefined
  const forwardInput = {
    analysis: () => (analysis ??= analyze(program)),
    names: input.names,
    requires: new Set(requires.map(({ node }) => node)),
  }
  const forwards = input.readsForwards ? forwardsIn(program, forwardInput) : []
  const forwarded = new Set(forwards.map((forward) => forward.require))
  const takes = forwards.flatMap((forward) => forward.takes)
  const others = requires.filter(({ node }) => !forwarded.has(node))
  if (input.readsForwards) {
    const analysisOf = forwardInput.analysis()
    for (const { node, specifier } of others) {
      takes.push(isUsedAsCallsOnly(analysisOf, node, input.names) ? WHOLE : held(specifier))
    }
  } else if (others.length > 0) takes.push(WHOLE)
  const given = new Set(forwards.flatMap((forward) => forward.given))
  if (given.size > 0 && !isMarkedEsModule(program)) given.add('default')
  return { given: [...given], takes }
}
