/**
 * A PostCSS plugin for tests, listed after a Nave plugin: it takes out the order statement that
 * plugin wrote, so a build has the stylesheets it had before the plugins wrote one. It removes a
 * top-level `@layer` list that starts, in the source, where its next sibling does, which only an
 * added statement does, and gives that sibling back the whitespace the statement took. Prune
 * parses a stylesheet that holds the atomic layer again once it has trimmed it, so there an added
 * statement is known by its text: a list of all seven names with nothing before the next rule.
 */
const SEVEN = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

const startOf = (node) => node.source?.start?.offset

const isAtSamePlace = (node, next) => startOf(node) !== undefined && startOf(node) === startOf(next)

const isWrittenAgainst = (node, next) => {
  const names = new Set(node.params.split(', '))
  return next.raws.before === '' && SEVEN.every((name) => names.has(name))
}

const hasAtomicBlock = (root) => {
  let isFound = false
  root.walkAtRules('layer', ({ nodes, params }) => {
    if (nodes !== undefined && params === 'atomic') isFound = true
  })
  return isFound
}

const isAdded = (node, next, isParsedAgain) =>
  node.type === 'atrule' &&
  node.name === 'layer' &&
  node.nodes === undefined &&
  next !== undefined &&
  (isAtSamePlace(node, next) || (isParsedAgain && isWrittenAgainst(node, next)))

/**
 * The plugin.
 */
const orderRemover = () => ({
  postcssPlugin: 'order-remover',
  OnceExit(root) {
    const isParsedAgain = hasAtomicBlock(root)
    root.each((node) => {
      const next = node.next()
      if (!isAdded(node, next, isParsedAgain)) return
      next.raws.before = node.raws.before
      node.remove()
    })
  },
})
orderRemover.postcss = true

module.exports = orderRemover
