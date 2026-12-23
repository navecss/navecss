/**
 * What the documents and the two printed texts say of a stylesheet that a template, a boundary or a
 * slot brings: the facts each must state, and the statements none may make any more. Not a test
 * file and registers no tests.
 */

/**
 * `text` with every run of whitespace as one space, so a fact is found wherever its lines break.
 */
export const flat = (text: string): string => text.replaceAll(/\s+/gu, ' ')

/**
 * A fact, by its subject, and the words that state it.
 */
export interface Fact {
  readonly subject: string
  readonly words: string
}

/**
 * The facts of `facts` that `text` does not state.
 */
export function missingFacts(text: string, facts: readonly Fact[]): string[] {
  return facts.filter((fact) => !flat(text).includes(flat(fact.words))).map((fact) => fact.subject)
}

/**
 * `text` without the words of the fact.
 */
export function without(text: string, fact: Fact): string {
  return flat(text).replaceAll(flat(fact.words), () => '')
}

/**
 * A statement that is no longer true: its subject, what it is recognised by, and a sentence that
 * makes it, for the control.
 */
export interface Removed {
  readonly subject: string
  readonly pattern: RegExp
  readonly sentence: string
}

/**
 * What neither printed text nor any document may say of such a stylesheet.
 */
export const REMOVED: readonly Removed[] = [
  {
    subject: 'where Next.js links it is not known, or was not measured',
    pattern: /links (?:that|such a) stylesheet (?:is not known|was not measured)/iu,
    sentence: 'Where Next.js links such a stylesheet is not known to this package.',
  },
  {
    subject: 'the fix is to import it from the layout instead',
    pattern: /import that stylesheet from the (?:route's|root) layout/iu,
    sentence: "To have one checked, import that stylesheet from the route's layout instead.",
  },
  {
    subject: 'a CSS Module can stay imported if the layout imports it too',
    pattern: /css module [^.]*stays? imported/iu,
    sentence: 'A CSS Module the boundary uses for its class names stays imported there too.',
  },
  {
    subject: 'one at the root puts every route under the warning',
    pattern: /puts every route/iu,
    sentence: 'A template at the root is part of every route, so it puts every route here.',
  },
  {
    subject: 'one at the root stops every build',
    pattern: /stops\s+every build/iu,
    sentence: 'A boundary that brings a stylesheet stops every build.',
  },
]

/**
 * The subjects of the removed statements that `text` still makes.
 */
export function statedAgain(text: string, removed: readonly Removed[] = REMOVED): string[] {
  return removed.filter(({ pattern }) => pattern.test(flat(text))).map(({ subject }) => subject)
}
