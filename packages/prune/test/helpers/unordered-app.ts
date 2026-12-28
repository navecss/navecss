/**
 * A generated Next app whose stylesheets carry no order statement. Apart from `order-remover.ts`,
 * so a test that builds nothing can use the remover without reaching `next-app.ts`. Not a test
 * file and registers no tests.
 */
import { createNextApp, type NextApp } from './next-app.ts'
import { installOrderRemover, removedConfig } from './order-remover.ts'

/**
 * `createNextApp()`, with the remover installed and listed after `@navecss/prune/postcss`.
 */
export function createUnorderedApp(...input: Parameters<typeof createNextApp>): NextApp {
  const app = createNextApp(...input)
  installOrderRemover(app)
  app.write({ 'postcss.config.mjs': removedConfig('@navecss/prune') })
  return app
}
