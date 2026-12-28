/**
 * The at-keyword of a PostCSS at-rule and the text after it, read by CSS's own rules. PostCSS cuts a
 * name at the first backslash (`@l\61yer mine` is named `l`, with the rest in its params) and keeps
 * escapes as written, so its `.name` alone misses a rule written with one.
 */
import type { AtRule } from 'postcss'

import { tokenize } from './directive/tokenizer.ts'

export interface AtKeyword {
  /**
   * The name in lower case, its escapes read; `undefined` when the text is no at-keyword.
   */
  readonly name: string | undefined
  /**
   * The text as authored from right after the name to the end of the prelude: the comments PostCSS
   * keeps in `raws.afterName`, `raws.params.raw` and `raws.between` included.
   */
  readonly prelude: string
  /**
   * Where `prelude` starts in the at-rule's own text, its `@` at 0.
   */
  readonly preludeStartIndex: number
}

/**
 * `atRule.params` as PostCSS's own stringifier would print it: `raws.params`
 * only when its recorded `value` still matches the live `params` — the same
 * staleness check PostCSS's own `stringifier` applies before trusting a
 * `raws` entry. An earlier plugin in the pipeline can reassign `.params`
 * without touching `.raws.params`, leaving that raw text (comments and all)
 * stale; reading it unconditionally would resolve a directive against a
 * prelude no longer authored anywhere in the AST.
 */
function currentParams(atRule: AtRule): string {
  const raw = atRule.raws.params
  if (raw?.value === atRule.params) return raw.raw
  return atRule.params
}

/**
 * Re-tokenizes `'@' + atRule.name + afterName + params + between` with the core
 * tokenizer to find the at-rule's real name across a boundary PostCSS's
 * own parser draws in the wrong place whenever an escape spans it. The prelude
 * is everything between the name and the end of the at-rule: PostCSS keeps a
 * comment there in `raws.afterName` (right after the name), in `raws.params.raw`
 * (between names) or in `raws.between` (before the `;`), so the three are joined.
 */
export function atKeywordOf(atRule: AtRule): AtKeyword {
  const afterName = atRule.raws.afterName ?? ' '
  const nameBoundary = 1 + atRule.name.length
  const full = `@${atRule.name}${afterName}${currentParams(atRule)}${atRule.raws.between ?? ''}`
  const token = tokenize(full)[0]
  if (token?.type !== 'at-keyword-token') {
    return { name: undefined, prelude: full.slice(nameBoundary), preludeStartIndex: nameBoundary }
  }
  // An escape pushes the real name past PostCSS's boundary; without one the two are the same.
  return {
    name: (token.structured?.value as string).toLowerCase(),
    prelude: full.slice(token.endIndex),
    preludeStartIndex: token.endIndex,
  }
}
