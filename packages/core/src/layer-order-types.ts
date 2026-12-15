/**
 * The shapes the layer order reader takes and returns. The reader returns data, never a message:
 * each host prints its own remedy, because the remedies differ between hosts.
 */

/**
 * One stylesheet of a page, in the order the page loads it: a named CSS text, or a named
 * stylesheet whose text could not be read. `conditions` are those the whole text sits under, such
 * as the `media` value of the link that loads it, each as written. `possiblyAbsent` marks a text
 * the page may not apply where it sits (a `disabled` link, a preload, a link whose `type` is not
 * CSS): a condition of its own, never printed. `mark` on an unreadable stylesheet is a label the
 * host gives it, handed back untouched on a result that names it and never read.
 */
export type LayerOrderEntry =
  | {
      readonly conditions?: readonly string[]
      readonly css: string
      readonly possiblyAbsent?: boolean
      readonly stylesheet: string
    }
  | {
      readonly mark?: string
      readonly stylesheet: string
      readonly unreadable: true
    }

/**
 * The text an `@import` reaches, named.
 */
export interface ImportedText {
  readonly stylesheet: string
  readonly css: string
}

/**
 * An `@import` target the host could not read, with a label for the reason that the reader hands
 * back untouched on a result that names the target, and never reads.
 */
export interface UnreadableText {
  readonly mark: string
}

export interface LayerOrderOptions {
  /**
   * Reads the target of an `@import` a text holds, given its URL and the name of the stylesheet
   * that holds it. Returns `undefined` for a target the build cannot read, such as another site's
   * URL, which then counts as an unreadable stylesheet at the `@import`'s position, or an
   * `UnreadableText` to give that stylesheet a mark. Without it, every `@import` target is
   * unreadable.
   */
  readonly readImport?: (
    url: string,
    stylesheet: string,
  ) => ImportedText | UnreadableText | undefined
}

/**
 * How many of Nave's seven layer names the page registered.
 */
export type LayerCount = 'all' | 'none' | 'some'

interface Counted {
  /**
   * How many of Nave's seven the page registers where every condition holds.
   */
  readonly count: LayerCount
  /**
   * The names of Nave's seven the page registers where every condition holds, in registration
   * order.
   */
  readonly registered: readonly string[]
  /**
   * Present, and `true`, when some combination of the page's conditions registers some of Nave's
   * seven and not all, other than exactly the two token layers.
   */
  readonly partial?: true
}

/**
 * What the reader says of a page, judged in every combination of its conditions: the order
 * holds; it is inverted, naming the layer registered earliest out of order, the stylesheet that
 * registered it and, when there are any, the conditions that registration sits under as written,
 * outermost first; or it cannot tell, naming the stylesheet it could not read before all seven
 * names were registered, with the mark its entry carried, if any.
 */
export type LayerOrder =
  | (Counted & { readonly outcome: 'holds' })
  | (Counted & {
      readonly conditions?: readonly string[]
      readonly layer: string
      readonly outcome: 'inverted'
      readonly stylesheet: string
    })
  | (Counted & {
      readonly mark?: string
      readonly outcome: 'cannot-tell'
      readonly stylesheet: string
    })

/**
 * One thing the reader found, in document order: a registration of one of Nave's names or their
 * parents, the deepest such name it reaches, with the conditions it sits under as written and those
 * it needs that are never printed, each as a key (an entry the page may not apply, by position, and
 * the rules before a late `@import` that the browser must drop); or a stylesheet it could not read.
 */
export type Found =
  | {
      readonly conditions: readonly string[]
      readonly kind: 'layer'
      readonly name: string
      readonly stylesheet: string
      readonly unprinted: readonly string[]
    }
  | { readonly kind: 'unreadable'; readonly mark?: string; readonly stylesheet: string }
