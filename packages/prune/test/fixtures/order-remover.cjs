/**
 * A PostCSS plugin for tests, listed after a Nave plugin: it takes out the order statement that
 * plugin wrote, so a build has the stylesheets it had before the plugins wrote one. It removes a
 * top-level `@layer` list that starts, in the source, where its next sibling does, which only an
 * added statement does, and gives that sibling back the whitespace the statement took.
 */
const startOf = (node) => node.source?.start?.offset

const isAdded = (node, next) =>
  node.type === 'atrule' &&
  node.name === 'layer' &&
  node.nodes === undefined &&
  next !== undefined &&
  startOf(node) !== undefined &&
  startOf(node) === startOf(next)

/**
 * The plugin.
 */
const orderRemover = () => ({
  postcssPlugin: 'order-remover',
  OnceExit(root) {
    root.each((node) => {
      const next = node.next()
      if (!isAdded(node, next)) return
      next.raws.before = node.raws.before
      node.remove()
    })
  },
})
orderRemover.postcss = true

module.exports = orderRemover
