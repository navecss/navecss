/**
 * The apps' files that are reached through a symbolic link a test points at another file: a row for
 * each kind of link, with what it leads to first and what it is moved to. Not a test file and
 * registers no tests.
 */
const CX = "import { cx } from '@navecss/core/cx'"

/**
 * The two atoms of a row: that of the file the link leads to first, and that of the other one.
 */
export type Atoms = readonly [one: string, two: string]

/**
 * One link of an app, and the files it is about.
 */
export interface MovedLink {
  readonly atoms: Atoms
  readonly files: Readonly<Record<string, string>>
  /**
   * Where the link is, relative to the app's directory.
   */
  readonly place: string
  /**
   * The route of the page that shows the file the link leads to.
   */
  readonly route: string
  /**
   * What the link leads to first, and what it is moved to, relative to the app's directory.
   */
  readonly targets: readonly [one: string, two: string]
  /**
   * What the link is, for a title.
   */
  readonly what: string
}

/**
 * A text only the file with this atom has, to find that file in webpack's saved cache.
 */
export const markOf = (atom: string): string => `shown-by-${atom}`

/**
 * A module that renders one atom.
 */
function view(atom: string, directive = ''): string {
  return `${directive}${CX}\n\nexport default function View() {\n  return <div className={cx('${atom}')} title="${markOf(atom)}" />\n}\n`
}

/**
 * A layout that renders one atom around its page.
 */
function layout(atom: string): string {
  return [
    CX,
    '',
    'export default function Layout({ children }) {',
    '  return (',
    `    <div className={cx('${atom}')} title="${markOf(atom)}">`,
    '      {children}',
    '    </div>',
    '  )',
    '}',
    '',
  ].join('\n')
}

/**
 * The same as `view`, without JSX, which webpack does not compile in `node_modules`.
 */
function packageView(atom: string): string {
  return `${CX}\nimport { createElement } from 'react'\n\nexport default function View() {\n  return createElement('div', { className: cx('${atom}'), title: '${markOf(atom)}' })\n}\n`
}

/**
 * A page that shows what the module `specifier` exports.
 */
export const pageShowing = (specifier: string): string =>
  `import View from '${specifier}'\n\nexport default function Page() {\n  return <View />\n}\n`

/**
 * A page with no atom of its own.
 */
const PLAIN_PAGE = 'export default function Page() {\n  return <p>page</p>\n}\n'

/**
 * The two targets of a link to a file, `shared/<name>-one.jsx` and `shared/<name>-two.jsx`.
 */
function twoFiles(
  name: string,
  atoms: Atoms,
  text: (atom: string) => string = view,
): Pick<MovedLink, 'files' | 'targets'> {
  const targets = [`shared/${name}-one.jsx`, `shared/${name}-two.jsx`] as const
  return { targets, files: { [targets[0]]: text(atoms[0]), [targets[1]]: text(atoms[1]) } }
}

/**
 * The two targets of a link to a folder, each holding the one file `file`.
 */
function twoFolders(
  name: string,
  file: string,
  atoms: Atoms,
): Pick<MovedLink, 'files' | 'targets'> {
  const targets = [`lib/${name}-one`, `lib/${name}-two`] as const
  return {
    targets,
    files: { [`${targets[0]}/${file}`]: view(atoms[0]), [`${targets[1]}/${file}`]: view(atoms[1]) },
  }
}

/**
 * The two targets of the link of a package `name`, both of the same version.
 */
function twoPackages(
  name: string,
  targets: readonly [one: string, two: string],
  atoms: Atoms,
): Pick<MovedLink, 'files' | 'targets'> {
  const manifest = JSON.stringify({
    name,
    version: '1.0.0',
    type: 'module',
    main: './index.js',
    dependencies: { '@navecss/core': '*' },
  })
  const files = targets.flatMap((target, at) => [
    [`${target}/package.json`, manifest],
    [`${target}/index.js`, packageView(atoms[at]!)],
  ])
  return { targets, files: Object.fromEntries(files) as Record<string, string> }
}

/**
 * The link of a page of `app/`, at the route `/<name>`.
 */
export function pageLink(name: string, atoms: Atoms): MovedLink {
  return {
    ...twoFiles(name, atoms),
    atoms,
    place: `app/${name}/page.jsx`,
    route: `/${name}`,
    what: 'a page of app/',
  }
}

/**
 * The link of a component that the page at `/<name>` imports.
 */
export function componentLink(name: string, atoms: Atoms): MovedLink {
  const { files, targets } = twoFiles(name, atoms)
  return {
    atoms,
    targets,
    files: { ...files, [`app/${name}/page.jsx`]: pageShowing(`@/components/${name}`) },
    place: `components/${name}.jsx`,
    route: `/${name}`,
    what: 'a component a page imports',
  }
}

/**
 * The link of the layout of the page at `/<name>`.
 */
export function layoutLink(name: string, atoms: Atoms): MovedLink {
  const { files, targets } = twoFiles(name, atoms, layout)
  return {
    atoms,
    targets,
    files: { ...files, [`app/${name}/page.jsx`]: PLAIN_PAGE },
    place: `app/${name}/layout.jsx`,
    route: `/${name}`,
    what: 'a layout',
  }
}

/**
 * The link of a client component that the page at `/<name>` imports.
 */
function clientLink(name: string, atoms: Atoms): MovedLink {
  const { files } = twoFiles(name, atoms, (atom) => view(atom, "'use client'\n\n"))
  const component = componentLink(name, atoms)
  return { ...component, files: { ...component.files, ...files }, what: 'a client component' }
}

/**
 * The link of a folder that the page at `/<name>` imports from.
 */
function folderLink(name: string, atoms: Atoms): MovedLink {
  const { files, targets } = twoFolders(name, 'card.jsx', atoms)
  return {
    atoms,
    targets,
    files: { ...files, [`app/${name}/page.jsx`]: pageShowing(`@/components/${name}/card`) },
    place: `components/${name}`,
    route: `/${name}`,
    what: 'a folder a page imports from',
  }
}

/**
 * The link of a folder of `app/` that holds the page at `/<name>`.
 */
function appFolderLink(name: string, atoms: Atoms): MovedLink {
  return {
    ...twoFolders(name, 'page.jsx', atoms),
    atoms,
    place: `app/${name}`,
    route: `/${name}`,
    what: 'a folder of app/ that holds a page',
  }
}

/**
 * The link of the package the page at `/<name>` imports, from the first of `targets` to the second.
 */
function packageLink(
  name: string,
  atoms: Atoms,
  { from, to, what }: { readonly from: string; readonly to: string; readonly what: string },
): MovedLink {
  const { files, targets } = twoPackages(`ui-${name}`, [from, to], atoms)
  return {
    atoms,
    targets,
    files: { ...files, [`app/${name}/page.jsx`]: pageShowing(`ui-${name}`) },
    place: `node_modules/ui-${name}`,
    route: `/${name}`,
    what,
  }
}

/**
 * The link of a page of `pages/`, at the route `/<name>`.
 */
function pagesLink(name: string, atoms: Atoms): MovedLink {
  return {
    ...twoFiles(name, atoms),
    atoms,
    place: `pages/${name}.jsx`,
    route: `/${name}`,
    what: 'a page of pages/',
  }
}

/**
 * The link of a page whose two targets have the same text, each importing the `part` beside it.
 */
function sameTextLink(name: string, atoms: Atoms): MovedLink {
  const folders = twoFolders(name, 'part.jsx', atoms)
  const [one, two] = folders.targets
  const targets = [`${one}/page.jsx`, `${two}/page.jsx`] as const
  const page = pageShowing('./part')
  return {
    atoms,
    targets,
    files: { ...folders.files, [targets[0]]: page, [targets[1]]: page },
    place: `app/${name}/page.jsx`,
    route: `/${name}`,
    what: 'a page, both files with the same text and different dates',
  }
}

/**
 * A row for each kind of link, by its letter. No atom is used twice.
 */
export const MOVED_LINKS = {
  a: pageLink('a', ['grid', 'block']),
  b: componentLink('b', ['truncate', 'hidden']),
  c: layoutLink('c', ['relative', 'absolute']),
  d: clientLink('d', ['itemsStart', 'itemsEnd']),
  e: folderLink('e', ['justifyCenter', 'justifyEnd']),
  f: appFolderLink('f', ['flexCol', 'flexWrap']),
  g: packageLink('g', ['wFull', 'hFull'], {
    from: 'packages/ui-g-one',
    to: 'packages/ui-g-two',
    what: 'that of a package, from one workspace package to another',
  }),
  h: packageLink('h', ['textLeft', 'textRight'], {
    from: 'node_modules/.pnpm/ui-h@1.0.0/node_modules/ui-h',
    to: 'packages/ui-h-two',
    what: 'that of a package, from an installed one to a workspace one',
  }),
  i: pagesLink('i', ['gap', 'noWrap']),
  j: sameTextLink('j', ['inlineFlex', 'inlineBlock']),
} as const satisfies Record<string, MovedLink>
