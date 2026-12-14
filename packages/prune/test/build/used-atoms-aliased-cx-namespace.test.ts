/**
 * AC-nextjs-used-atoms-17 for AC-used-atoms-52 row 65 (a), on a real `next build` of the newest
 * Next.js on both bundlers: a package `keepFor` lists that takes Nave's `cx` as a namespace through
 * a specifier of its own, `import * as m from '#cx'`, and uses it only as `m.cx(...)`, builds green
 * and its built CSS holds a rule for the atom it names, with the application importing only the
 * component. The same package handing the member out, `export const cn = m.cx`, still stops the
 * build and names the package's entry, so the green is not a build that reads nothing. A package
 * that also writes `export {} from '#cx'`, which forwards no name, builds green the same way.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { builtAtoms, BUNDLERS, configText, TIMEOUT } from '../helpers/used-atoms-build.ts'
import { dependency } from '../helpers/used-atoms-fixture.ts'
import { IMPORT } from '../helpers/used-atoms-rows.ts'

const CALLED = "import * as m from '#cx'\nexport const Menu = (v) => m.cx('flex', v)\n"
const HANDED_OUT = `${CALLED}export const cn = m.cx\n`
const FORWARDING_NONE = `${IMPORT}export const Menu = (v) => cx('flex', v)\nexport {} from '#cx'\n`
const PAGE =
  "import { Menu } from '@acme/ui'\n\nexport default function Page() {\n  return <main className={Menu()} />\n}\n"

/**
 * Installs `@acme/ui` with `entry` as its `index.js` and `#cx` naming Nave's `cx` file.
 */
function install(app: NextApp, entry: string): void {
  const files = dependency(
    '@acme/ui',
    { 'index.js': entry },
    { imports: { '#cx': '@navecss/core/cx' } },
  )
  app.write(
    Object.fromEntries(
      Object.entries(files).map(([file, text]) => [`node_modules/@acme/ui/${file}`, text]),
    ),
  )
}

interface Builds {
  readonly app: NextApp
  readonly atoms: string[]
  readonly called: Run
  readonly forwardingAtoms: string[]
  readonly forwardingNone: Run
  readonly handedOut: Run
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-nextjs-used-atoms-17: row 65 (a), a namespace take of cx through the package’s own specifier, on a real next build${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(BUNDLERS)('%s, newest', (_name, flags) => {
      let builds: Builds
      beforeAll(async () => {
        const app = createNextApp(configText({ keepFor: { '@acme/ui': ['flex'] } }))
        app.write({ 'app/page.jsx': PAGE })
        install(app, CALLED)
        const called = await app.next(['build', ...flags])
        const atoms = builtAtoms(app)
        install(app, HANDED_OUT)
        app.delete('.next')
        const handedOut = await app.next(['build', ...flags])
        install(app, FORWARDING_NONE)
        app.delete('.next')
        const forwardingNone = await app.next(['build', ...flags])
        const forwardingAtoms = builtAtoms(app)
        builds = { app, atoms, called, forwardingAtoms, forwardingNone, handedOut }
      }, TIMEOUT)
      afterAll(async () => {
        await builds.app.remove()
      })

      it('the namespace used only as m.cx(...) builds green, and its CSS holds a rule for flex', () => {
        const { code, output } = builds.called

        expect(code, output).toBe(0)
        expect(builds.atoms).toEqual(['flex'])
      })

      it("a package that also writes export {} from '#cx' builds green, and its CSS holds a rule for flex", () => {
        const { code, output } = builds.forwardingNone

        expect(code, output).toBe(0)
        expect(builds.forwardingAtoms).toEqual(['flex'])
      })

      it('the same package exporting m.cx stops the build and names its entry', () => {
        const { code, output } = builds.handedOut

        expect(code, output).not.toBe(0)
        expect(output).toContain('node_modules/@acme/ui/index.js')
      })
    })
  },
  TIMEOUT,
)
