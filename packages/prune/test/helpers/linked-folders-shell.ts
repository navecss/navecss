/**
 * An app whose page shell, its root layout and its page, is in a folder of `app/` that is a
 * symbolic link, with the only skip link of the app in that layout. Not a test file and registers
 * no tests.
 */

const SKIP_LINK = [
  '        <a id="skip" href="#main" className="nave-sr-only nave-sr-only-focusable">',
  '          Skip to content',
  '        </a>',
]

/**
 * The app's files, with the skip link or without it, and the link that leads to the shell.
 */
export function shellFiles(hasSkipLink = true): Record<string, string> {
  return {
    'shared/site/globals.css':
      "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n",
    'shared/site/layout.jsx': [
      "import './globals.css'",
      '',
      'export default function RootLayout({ children }) {',
      '  return (',
      '    <html lang="en">',
      '      <body>',
      ...(hasSkipLink ? SKIP_LINK : []),
      '        <main id="main">{children}</main>',
      '      </body>',
      '    </html>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'shared/site/page.jsx': [
      "import { cx } from '@navecss/core/cx'",
      '',
      'export default function Page() {',
      "  return <h1 className={cx('flex')}>Shop</h1>",
      '}',
      '',
    ].join('\n'),
  }
}

export const SHELL_LINKS = { 'app/(site)': 'shared/site' }
