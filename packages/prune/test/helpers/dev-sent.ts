/**
 * What a dev server sends for a page, wherever its bundler puts the CSS. Not a test file and
 * registers no tests.
 */
import type { DevServer } from './next-dev.ts'

/**
 * What the dev server sends for `route`: the CSS it links and its scripts, which is where webpack
 * puts a Pages Router page's CSS.
 */
export async function sentFor(server: DevServer, route: string): Promise<string> {
  const { text } = await server.get(route)
  const sources = text
    .matchAll(/<script[^>]*\ssrc="([^"]+)"/gu)
    .map((match) => match[1]!)
    .toArray()
  const scripts = await Promise.all(sources.map((source) => server.get(source)))
  return [await server.css(route), ...scripts.map((script) => script.text)].join('\n')
}
