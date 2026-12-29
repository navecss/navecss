/**
 * An app whose root layout is in a linked folder, built and read in Chromium: the skip link in that
 * layout is hidden until it has focus, and then shown, as in the build that ships every atom.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { entriesOf, flattenAtomic } from '../helpers/atoms-flatten.ts'
import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { SHELL_LINKS, shellFiles } from '../helpers/linked-folders-shell.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { layerAtoms } from '../helpers/s3-used-atoms.ts'
import { linkAll } from '../helpers/symlinks.ts'
import { buildApp, createVariantApp, FLOORS } from '../helpers/whole-atoms-app.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const SKIP_LINK_ATOMS = ['srOnly', 'srOnlyFocusable']

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * The app built on the cell, as `variant` ships its atoms.
 */
async function built(
  cell: Cell,
  variant: 'every' | 'trimmed',
  hasSkipLink = true,
): Promise<NextApp> {
  const app = await createVariantApp(cell, variant, FLOORS[0]!, shellFiles(hasSkipLink))
  apps.push(app)
  app.delete('app')
  linkAll(app.dir, SHELL_LINKS)
  const run = await buildApp(app, cell)
  noteNextCrash(run.output)
  expect(run.code, `${variant}\n${run.output}`).toBe(0)
  return app
}

/**
 * What each selector of the atoms declares, by its at-rules. The rules of one selector are put
 * together: webpack's minifier moves declarations two atoms share into a rule of their own, so the
 * build that ships every atom can split a rule the trimmed one keeps whole.
 */
function declaredFor(css: string, atoms: readonly string[]): Record<string, string[]> {
  const layer = flattenAtomic(css)
  const entries = atoms.flatMap((atom) => entriesOf(layer, atom))
  const declared: Record<string, string[]> = {}
  for (const { atRules, declarations, selector } of entries) {
    const key = [...atRules, selector].join(' ')
    declared[key] = [...(declared[key] ?? []), ...declarations].toSorted((a, b) =>
      a.localeCompare(b),
    )
  }
  return declared
}

const PROPERTIES = ['position', 'width', 'clip-path'] as const

/**
 * What the skip link computes before it has focus, and after Tab from the top of the page.
 */
async function skipLinkOf(app: NextApp): Promise<{ before: string[]; focused: string[] }> {
  const server = await app.start()
  const read = (page: Parameters<typeof computed>[0]): Promise<string[]> =>
    Promise.all(PROPERTIES.map((property) => computed(page, '#skip', property)))
  try {
    await server.get('/')
    return await withPage(async (page) => {
      await page.goto(server.origin)
      const before = await read(page)
      await page.keyboard.press('Tab')
      const id = await page.evaluate<string>('document.activeElement && document.activeElement.id')
      if (id !== 'skip') throw new Error(`Tab reached ${id}, not the skip link`)
      return { before, focused: await read(page) }
    })
  } finally {
    await server.stop()
  }
}

describe.skipIf(SKIP !== undefined)(
  `the page shell in a linked folder${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    describe.each(cells().map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it(
          'AC-layer-order-default-38: its skip link ships whole, and computes on focus what the every-atom build computes',
          async () => {
            const [every, trimmed] = [await built(cell, 'every'), await built(cell, 'trimmed')]

            expect(layerAtoms(trimmed.builtCss())).toEqual(['flex', ...SKIP_LINK_ATOMS])
            expect(declaredFor(trimmed.builtCss(), SKIP_LINK_ATOMS)).toEqual(
              declaredFor(every.builtCss(), SKIP_LINK_ATOMS),
            )

            const wanted = await skipLinkOf(every)
            // The reference is not vacuous: the link is out of sight, then in it.
            expect(wanted.before).toEqual(['absolute', '1px', 'inset(50%)'])
            expect(wanted.focused[0]).toBe('static')
            expect(wanted.focused[2]).toBe('none')

            expect(await skipLinkOf(trimmed)).toEqual(wanted)
          },
          TIMEOUT,
        )

        it(
          'AC-layer-order-default-38: control: without the skip link neither atom ships',
          async () => {
            const app = await built(cell, 'trimmed', false)

            expect(layerAtoms(app.builtCss())).toEqual(['flex'])
          },
          TIMEOUT,
        )
      },
    )
  },
)
