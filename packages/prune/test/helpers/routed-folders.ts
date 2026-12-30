/* eslint-disable unicorn/no-incorrect-template-string-interpolation -- fixture sources are JSX text, whose braces are not template placeholders */
/**
 * Pages in folders whose name says nothing about whether Next.js routes them: one that starts with
 * a dot, one named `node_modules`, and, in `pages/`, one that starts with `_`. Each file uses one
 * atom that no other does. Not a test file and registers no tests.
 */
import { rendering } from './linked-entries.ts'

const CX = "import { cx } from '@navecss/core/cx'"

/**
 * A page that renders one element with the class `argument` gives, written without JSX, which
 * Next.js does not compile under `node_modules`.
 */
export function plainPage(argument: string): string {
  return `import { createElement } from 'react'\n${CX}\n\nexport default function Shown(props) {\n  return createElement('div', { className: cx(${argument}) })\n}\n`
}

/**
 * A layout whose element has the class of `atom`.
 */
function layoutWith(atom: string): string {
  return `${CX}\n\nexport default function Layout({ children }) {\n  return <div className={cx('${atom}')}>{children}</div>\n}\n`
}

/**
 * A route handler that answers with the class of `atom`.
 */
function routeWith(atom: string): string {
  return `${CX}\n\nexport const dynamic = 'force-static'\n\nexport function GET() {\n  return new Response(cx('${atom}'))\n}\n`
}

interface RoutedFile {
  readonly atom: string
  readonly file: string
  /**
   * The route Next.js lists for the file; absent for a layout and for a file it does not route.
   */
  readonly route?: string
  readonly text: string
}

/**
 * The files, by row. Next.js does not route the last one, which is in a private folder of `app/`.
 */
export const ROUTED_FILES: Readonly<Record<string, RoutedFile>> = {
  a: {
    file: 'app/.well-known/x/page.jsx',
    atom: 'grid',
    text: rendering('grid'),
    route: '/.well-known/x',
  },
  b: { file: 'app/.well-known/x/layout.jsx', atom: 'truncate', text: layoutWith('truncate') },
  c: {
    file: 'app/.well-known/r/route.js',
    atom: 'textLeft',
    text: routeWith('textLeft'),
    route: '/.well-known/r',
  },
  d: { file: 'app/(g)/.dot/page.jsx', atom: 'gap', text: rendering('gap'), route: '/.dot' },
  e: {
    file: 'app/node_modules/n/page.js',
    atom: 'hFull',
    text: plainPage("'hFull'"),
    route: '/node_modules/n',
  },
  f: { file: 'pages/.dot/y.jsx', atom: 'block', text: rendering('block'), route: '/.dot/y' },
  g: {
    file: 'pages/.dot/_q/w.jsx',
    atom: 'relative',
    text: rendering('relative'),
    route: '/.dot/_q/w',
  },
  h: {
    file: 'pages/node_modules/z.js',
    atom: 'wFull',
    text: plainPage("'wFull'"),
    route: '/node_modules/z',
  },
  i: { file: 'app/.well-known/_p/z/page.jsx', atom: 'hidden', text: rendering('hidden') },
}

/**
 * The files of the rows, by path, with `app/` and `pages/` under `base`.
 */
export function routedFiles(base: '' | 'src/' = ''): Record<string, string> {
  return Object.fromEntries(
    Object.values(ROUTED_FILES).map(({ file, text }) => [`${base}${file}`, text]),
  )
}

/**
 * The atoms that ship: those of every row but the private folder's.
 */
export const ROUTED_ATOMS: readonly string[] = Object.entries(ROUTED_FILES)
  .filter(([letter]) => letter !== 'i')
  .map(([, { atom }]) => atom)
  .toSorted((a, b) => a.localeCompare(b))

/**
 * The same page in the folder of row a, e and f, with a call the build cannot read, and where in
 * the file that call's argument is.
 */
export const UNREADABLE_FILES: Readonly<
  Record<string, { readonly at: string; readonly text: string }>
> = Object.fromEntries(
  ['a', 'e', 'f'].map((letter) => {
    const text = plainPage('props.look')
    const lines = text.split('\n')
    const line = lines.findIndex((one) => one.includes('props.look'))
    return [
      ROUTED_FILES[letter]!.file,
      { text, at: `${line + 1}:${lines[line]!.indexOf('props.look') + 1}` },
    ]
  }),
)
