/**
 * What the stop message of the layer order check must say as its remedy, as a list of what is
 * wrong with a message: the root layout, the restating `@import`, and the statement that an inline
 * `<style>` does not fix the order, never an offer to put one. Empty when the message is right.
 * Not a test file and registers no tests.
 */

/**
 * A verb that offers something, then an inline `<style>` in the same sentence.
 */
const OFFERS_STYLE = /\b(?:add|insert|place|put|use|write)\b[^.]*<style>/iu

/**
 * What is wrong with the remedy a stop message gives.
 */
export function remedyProblems(message: string): string[] {
  const problems: string[] = []
  if (!message.includes('app/layout')) problems.push("it does not name the root layout's path")
  if (!message.includes("@import url('@navecss/core/layers');")) {
    problems.push('it does not give the restating @import')
  }
  if (!message.includes('inline <style> does not fix')) {
    problems.push('it does not say an inline <style> does not fix the order')
  }
  if (OFFERS_STYLE.test(message)) problems.push('it offers an inline <style> as the fix')
  return problems
}
