/**
 * The builds that wrote no page's manifest, by the project they are of, with what the check says of
 * each. Not a test file and registers no tests.
 */
import { mkdirSync, renameSync, symlinkSync } from 'node:fs'
import path from 'node:path'

import type { HookConfig } from '../../src/hook.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { KeyShape } from './layer-order-next.ts'
import type { Said } from './layer-order-placed.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'
import type { Sheet } from './plugin-run.ts'
import type { Project } from './project.ts'

import { markdownWarning } from '../../src/texts.ts'
import { goodRoute } from './layer-order-next.ts'
import {
  BUILT_INS,
  builtOf,
  deleteOwnManifests,
  plantRouteHandlerManifest,
  renameOwnManifests,
} from './layer-order-strict-synth-builds.ts'

const PAGE = 'export default function Page() {\n  return null\n}\n'
const LAYOUT = 'export default 1\n'
const HANDLER = 'export const GET = 1\n'

/**
 * A stylesheet that uses an atom through `@nave`, so the record holds a use and the CSS no atom.
 */
const DIRECTIVE: Sheet = {
  css: '@layer components.consumer {\n  .card {\n    @nave flex;\n  }\n}\n',
  file: 'styles/card.css',
}

const NO_MANIFEST: readonly Said[] = [{ kind: 'no manifest', listed: [] }]

/**
 * The project of a build that wrote no page's manifest, and what is done to a build of it.
 */
interface Copy {
  readonly config?: HookConfig
  /**
   * What is done to the manifests; the project's own are deleted when absent.
   */
  readonly doctor?: (project: Project) => void
  readonly files: Readonly<Record<string, string>>
  readonly hasPage: boolean
  readonly prepare?: (project: Project) => void
  readonly prints?: readonly string[]
  readonly what: string
}

/**
 * Moves the page out of `app/` and leaves a symlink to it there.
 */
function linkPage(project: Project): void {
  const [page, moved] = [path.join(project.dir, 'app/page.tsx'), path.join(project.dir, 'shared')]
  mkdirSync(moved)
  renameSync(page, path.join(moved, 'page.tsx'))
  symlinkSync(path.join(moved, 'page.tsx'), page)
}

const COPIES: Readonly<Record<string, Copy>> = {
  a: { what: 'app', files: { 'app/page.tsx': PAGE, 'app/layout.tsx': LAYOUT }, hasPage: true },
  b: {
    what: 'src/app',
    files: { 'src/app/page.tsx': PAGE, 'src/app/layout.tsx': LAYOUT },
    hasPage: true,
  },
  c: {
    what: 'a handler under app and a page under src/app',
    files: { 'app/api/route.ts': HANDLER, 'app/layout.tsx': LAYOUT, 'src/app/page.tsx': PAGE },
    hasPage: false,
  },
  d: { what: 'the Pages Router alone', files: { 'pages/index.tsx': PAGE }, hasPage: false },
  e: {
    what: 'a page below a folder',
    files: { 'app/shop/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: true,
  },
  f: {
    what: 'a page.mdx under pageExtensions',
    config: { pageExtensions: ['mdx'] },
    files: { 'app/page.mdx': '# Home\n', 'app/layout.tsx': LAYOUT },
    hasPage: true,
    prints: [markdownWarning(['app/page.mdx'])],
  },
  g: {
    what: 'a page in a private folder',
    files: { 'app/_lib/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: false,
  },
  h: {
    what: 'a page that is a symlink',
    files: { 'app/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: true,
    prepare: linkPage,
  },
  i: {
    what: 'a page in a private folder below a routed one',
    files: { 'app/shop/_lib/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: false,
  },
  j: {
    what: 'the pages’ manifests deleted and a handler’s kept',
    doctor: (project) => {
      deleteOwnManifests(project)
      plantRouteHandlerManifest(project)
    },
    files: { 'app/page.tsx': PAGE, 'app/api/route.ts': HANDLER, 'app/layout.tsx': LAYOUT },
    hasPage: true,
  },
  k: {
    what: 'the pages’ manifests renamed and a handler’s kept',
    doctor: (project) => {
      renameOwnManifests(project)
      plantRouteHandlerManifest(project)
    },
    files: { 'app/page.tsx': PAGE, 'app/api/route.ts': HANDLER, 'app/layout.tsx': LAYOUT },
    hasPage: true,
  },
  l: {
    what: 'the project of row c with the handler’s manifest kept',
    doctor: (project) => {
      deleteOwnManifests(project)
      plantRouteHandlerManifest(project)
    },
    files: { 'app/api/route.ts': HANDLER, 'app/layout.tsx': LAYOUT, 'src/app/page.tsx': PAGE },
    hasPage: false,
  },
  m: { what: 'a page.ts', files: { 'app/page.ts': PAGE }, hasPage: true },
  n: { what: 'a page.jsx', files: { 'app/page.jsx': PAGE }, hasPage: true },
  o: { what: 'a page.js', files: { 'app/page.js': PAGE }, hasPage: true },
  p: {
    what: 'a page below a folder with an underscore in its name',
    files: { 'app/my_shop/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: true,
  },
  q: {
    what: 'a page two folders below a private one',
    files: { 'app/_lib/shop/page.tsx': PAGE, 'app/layout.tsx': LAYOUT },
    hasPage: false,
  },
  r: {
    what: 'a page.mdx with no pageExtensions',
    files: { 'app/page.mdx': '# Home\n', 'app/api/route.ts': HANDLER },
    hasPage: false,
    prints: [markdownWarning(['app/page.mdx'])],
  },
  s: {
    what: 'files that only end or open as a page does',
    files: { 'app/homepage.tsx': PAGE, 'app/page.module.css': '', 'app/api/route.ts': HANDLER },
    hasPage: false,
  },
  t: {
    what: 'a folder named page.tsx',
    files: { 'app/page.tsx/part.ts': LAYOUT, 'app/api/route.ts': HANDLER },
    hasPage: false,
  },
}

/**
 * The rows of a copy: with atoms in the CSS and with none, each in `.next` and in a build directory
 * the config names, and, for one with a page, under `experimental.inlineCss`.
 */
function copyRows(id: string, copy: Copy): SignRow[] {
  const { config, doctor = deleteOwnManifests, files, hasPage, prepare, prints = [], what } = copy
  const says = hasPage ? NO_MANIFEST : []
  return ['atoms', 'no atom'].flatMap((css): SignRow[] => {
    // An atom that no code uses, or a use that leaves no atom in the CSS.
    const options: NaveOptions = css === 'atoms' ? { keep: ['grid'] } : {}
    const build = async (shape: KeyShape, distDir = '.next'): Promise<Project> => {
      const project = await builtOf({
        files: { ...files },
        options,
        others: css === 'atoms' ? [] : [DIRECTIVE],
        routes: [goodRoute('ok'), ...BUILT_INS()],
        shape,
        ...(prepare !== undefined && { prepare }),
      })
      doctor(project)
      if (distDir !== '.next') {
        renameSync(path.join(project.dir, '.next'), path.join(project.dir, distDir))
      }
      return project
    }
    const row = { make: build, name: `${id}, ${what}, ${css}`, options, prints, says }
    return [
      { ...row, ...(config && { config }) },
      {
        ...row,
        config: { ...config, recordDistDir: 'out' },
        distDir: 'out',
        make: (shape) => build(shape, 'out'),
        name: `${row.name}, distDir`,
      },
      ...(hasPage
        ? [
            {
              ...row,
              config: { ...config, isInlineCss: true },
              isSilentByDefault: true,
              name: `${row.name}, inlineCss`,
            },
          ]
        : []),
    ]
  })
}

/**
 * A build that wrote no page's manifest, by the letter of its project.
 */
export function noPageManifestRows(): Record<string, SignRows> {
  return Object.fromEntries(Object.entries(COPIES).map(([id, copy]) => [id, copyRows(id, copy)]))
}
