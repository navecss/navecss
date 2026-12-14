/**
 * What the layer-order recipe rows share: the verdict read off two probes, and the `/nested` route,
 * whose own layout imports a stylesheet that declares the probe layers. Not a test file and
 * registers no tests.
 */
import { computed, withPage } from './chromium.ts'

export type Verdict = 'holds' | 'inverted'

export const CX = "import { cx } from '@navecss/core/cx'"

const NESTED_CSS =
  '@layer overrides {\n  #nested-probe-o {\n    display: block;\n  }\n}\n' +
  '@layer components.consumer {\n  #nested-probe-c {\n    display: block;\n  }\n}\n'

/**
 * The files of a route at `/nested`: its layout imports the stylesheet that declares the layers,
 * and renders two probes of its own.
 */
export function nestedFiles(): Record<string, string> {
  return {
    'app/nested/nested.css': NESTED_CSS,
    'app/nested/layout.jsx': [
      "import './nested.css'",
      CX,
      '',
      'export default function NestedLayout({ children }) {',
      '  return (',
      '    <section>',
      '      <div id="nested-probe-o" className={cx(\'hidden\')} />',
      '      <div id="nested-probe-c" className={cx(\'hidden\')} />',
      '      {children}',
      '    </section>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'app/nested/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
  }
}

/**
 * `holds` when both probes compute `block`, `inverted` when both compute `none`, else nothing.
 */
export function verdictOf(display: {
  readonly consumer: string
  readonly overrides: string
}): Verdict | undefined {
  if (display.overrides === 'block' && display.consumer === 'block') return 'holds'
  if (display.overrides === 'none' && display.consumer === 'none') return 'inverted'
  return undefined
}

/**
 * The verdict for the probes of the `/nested` route, read from the server at `origin`. Fails,
 * naming both values, when they are neither both `block` nor both `none`.
 */
export async function measureNested(origin: string): Promise<Verdict> {
  const display = await withPage(async (page) => {
    await page.goto(`${origin}/nested`)
    return {
      overrides: await computed(page, '#nested-probe-o', 'display'),
      consumer: await computed(page, '#nested-probe-c', 'display'),
    }
  })
  const verdict = verdictOf(display)
  if (verdict === undefined) {
    throw new Error(
      `/nested: the probes are neither held nor inverted: #nested-probe-o computes "${display.overrides}", #nested-probe-c computes "${display.consumer}"`,
    )
  }
  return verdict
}
