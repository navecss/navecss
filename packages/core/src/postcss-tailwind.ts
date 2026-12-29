/**
 * What Tailwind CSS 4's PostCSS plugin does to a `@nave` when it is listed beside this one. It
 * compiles in its `Once`, which PostCSS runs for every plugin before any visitor, and drops each
 * at-rule it does not know that has no block, or only comments in one. This file answers where
 * Tailwind is in the list, whether it will compile a stylesheet, and which directives it dropped.
 */
import type {
  ChildNode,
  Container,
  Parser,
  Plugin,
  AtRule as PostCSSAtRule,
  Result,
  Root,
  Syntax,
} from 'postcss'

import { matchNaveAtRule } from './postcss-at-rule.ts'

/**
 * The name Tailwind CSS 4's plugin has in PostCSS's list. Tailwind CSS 3's has none there.
 */
const TAILWIND = 'tailwindcss'
const NAVE_PLUGINS: ReadonlySet<unknown> = new Set(['postcss-nave', 'postcss-nave-prune'])

/**
 * The at-rules Tailwind looks for: it leaves a stylesheet with none of them as it is.
 */
const COMPILED = /^(?:apply|config|import|plugin|reference|tailwind|theme|variant)$/

/**
 * The hooks PostCSS calls as it visits the nodes, and `prepare`, which can add any of them.
 */
const VISITS = /^(?:prepare|(?:AtRule|Comment|Declaration|Document|Root|Rule)(?:Exit)?)$/

const nameOf = (plugin: object): unknown => (plugin as Partial<Plugin>).postcssPlugin

export interface Neighbours {
  /**
   * Tailwind's plugin is listed ahead of `plugin`, and no Nave plugin ahead of Tailwind's.
   */
  readonly isTailwindAhead: boolean
  /**
   * Tailwind's plugin is listed after `plugin`.
   */
  readonly isTailwindBehind: boolean
  /**
   * Another plugin in the list can work in visitors, so it can still change a rule.
   */
  readonly hasVisitors: boolean
}

/**
 * What else is in the list `plugin` runs in.
 */
export function neighboursOf(plugin: Plugin, result: Result): Neighbours {
  const listed: readonly object[] = result.processor.plugins
  const own = listed.indexOf(plugin)
  const first = listed.findIndex((other) => nameOf(other) === TAILWIND)
  return {
    isTailwindAhead:
      first !== -1 &&
      first < own &&
      listed.slice(0, first).every((other) => !NAVE_PLUGINS.has(nameOf(other))),
    isTailwindBehind: listed.slice(own + 1).some((other) => nameOf(other) === TAILWIND),
    hasVisitors: listed.some(
      (other) => other !== plugin && Object.keys(other).some((hook) => VISITS.test(hook)),
    ),
  }
}

/**
 * Whether Tailwind compiles the stylesheet.
 */
export function isCompiledByTailwind(root: Root): boolean {
  let isFound = false
  root.walkAtRules(COMPILED, () => {
    isFound = true
    return false
  })
  return isFound
}

/**
 * Every `@nave` directive under `container`, top to bottom.
 */
export function directivesIn(container: Container<ChildNode>): PostCSSAtRule[] {
  const found: PostCSSAtRule[] = []
  container.walkAtRules((atRule) => {
    if (matchNaveAtRule(atRule).isNave) found.push(atRule)
  })
  return found
}

/**
 * Whether Tailwind drops the directive: it has no block, or a block with nothing but comments.
 */
export function isBare(directive: PostCSSAtRule): boolean {
  return (directive.nodes ?? []).every((node) => node.type === 'comment')
}

/**
 * Whether a directive Tailwind would have dropped is still in the stylesheet.
 */
export function hasBareDirective(root: Root): boolean {
  return directivesIn(root).some((directive) => isBare(directive))
}

/**
 * The parser PostCSS read the stylesheet with, `standard` when the list was given none.
 */
function parserOf({ opts }: Result, standard: Parser): Parser {
  const given = opts.parser ?? opts.syntax
  if (given === undefined) return standard
  return (given as Syntax).parse ?? (given as Parser)
}

/**
 * The directives Tailwind, listed ahead, dropped: those of the text PostCSS was handed, when the
 * stylesheet that reached this plugin holds none. They are found by parsing that text again, so
 * the word in a comment, a string or a selector is not one.
 */
export function droppedAhead(root: Root, result: Result, parse: Parser): PostCSSAtRule[] {
  const text = root.source?.input.css
  if (text === undefined || hasBareDirective(root)) return []
  try {
    const read = parserOf(result, parse)(text, result.opts) as Root
    return directivesIn(read).filter((directive) => isBare(directive))
  } catch {
    // PostCSS read this text once, so only a parser that depends on more than the text fails here.
    return []
  }
}
