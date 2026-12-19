/**
 * The stylesheet "from another site" of the external-stylesheet rows: a local HTTP server answering
 * `/ext.css` with a stylesheet that registers `overrides` and nothing else, counting its requests.
 * To a build, an `http://127.0.0.1:<port>/ext.css` URL is another site's. Not a test file and
 * registers no tests.
 */
import type { AddressInfo } from 'node:net'

import { createServer } from 'node:http'

import { HEADER_FILES, layoutOf, SETUP_CSS, STATEMENT } from './layer-order-next-apps.ts'

export interface ExternalSheet {
  /**
   * How many times the server answered `/ext.css` since it started or was last reset.
   */
  readonly fetches: () => number
  readonly reset: () => void
  readonly stop: () => Promise<void>
  readonly url: string
}

/**
 * Starts the server on a free port of 127.0.0.1.
 */
export async function serveExternal(css = '@layer overrides;\n'): Promise<ExternalSheet> {
  let count = 0
  const server = createServer((request, response) => {
    if (request.url?.startsWith('/ext.css') === true) {
      count += 1
      response.writeHead(200, { 'content-type': 'text/css' })
      response.end(css)
    } else {
      response.writeHead(404)
      response.end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}/ext.css`,
    fetches: () => count,
    reset: () => {
      count = 0
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

export type ExternalFixture =
  'import-behind-js-first' | 'import-first' | 'link' | 'link-precedence' | 'statement-first'

const HEADER = "import { Header } from './header'"

/**
 * The files of a one-route app that brings the external stylesheet in one of the ways the rows
 * measure. `import-first`: `app.css` opens with an `@import` of the stylesheet, before Nave's
 * layers. `import-behind-js-first`: the same, with `@navecss/core/layers` the first import of the
 * root layout. `statement-first`: `app.css` opens with the literal order statement and then the
 * `@import`. `link` and `link-precedence`: no `@import`, and a `<link>` in the root layout's head.
 */
export function externalFiles(fixture: ExternalFixture, url: string): Record<string, string> {
  const withApp = (
    app: string,
    imports: readonly string[],
    head?: string,
  ): Record<string, string> => ({
    ...HEADER_FILES,
    'app/app.css': app,
    'app/layout.jsx': layoutOf(imports, head),
  })
  const external = `@import url('${url}');\n`
  switch (fixture) {
    case 'import-behind-js-first': {
      return withApp(external + SETUP_CSS, [
        "import '@navecss/core/layers'",
        "import './app.css'",
        HEADER,
      ])
    }
    case 'import-first': {
      return withApp(external + SETUP_CSS, ["import './app.css'", HEADER])
    }
    case 'link': {
      return withApp(
        SETUP_CSS,
        ["import './app.css'", HEADER],
        `<link rel="stylesheet" href="${url}" />`,
      )
    }
    case 'link-precedence': {
      return withApp(
        SETUP_CSS,
        ["import './app.css'", HEADER],
        `<link rel="stylesheet" href="${url}" precedence="default" />`,
      )
    }
    case 'statement-first': {
      return withApp(`${STATEMENT}\n${external}@import url('@navecss/core');\n`, [
        "import './app.css'",
        HEADER,
      ])
    }
  }
}

/**
 * A six-route app whose pages each import the same stylesheet (`app.css`, opening with the
 * external `@import`), five of them with a stylesheet of their own, under a root layout with no CSS
 * of its own. The probes are on `/`.
 */
export function sixRouteFiles(url: string): Record<string, string> {
  const files: Record<string, string> = {
    ...HEADER_FILES,
    'app/app.css': `@import url('${url}');\n${SETUP_CSS}`,
    'app/layout.jsx': layoutOf([
      "import '@navecss/core/layers'",
      "import { Header } from './header'",
    ]),
    'app/page.jsx':
      "import './app.css'\n\nexport default function Page() {\n  return <main />\n}\n",
  }
  for (const name of ['a', 'b', 'c', 'd', 'e']) {
    files[`app/${name}/page.jsx`] =
      `import '../app.css'\nimport './${name}.css'\n\nexport default function Page() {\n  return <main className="${name}" />\n}\n`
    files[`app/${name}/${name}.css`] = `.${name} {\n  color: red;\n}\n`
  }
  return files
}
