/**
 * The projects whose links loop as real apps: laid out, built in a process group of their own with a
 * time limit, and what the build left. A build of such a project can hang, take all the memory there
 * is, or exit 0 with nothing built, so what it left is what counts. Not a test file and registers no
 * tests.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import path from 'node:path'

import type { LoopingProject } from './looping-links.ts'
import type { NextApp, Run } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { checkLink, linkFolders, linkToFolder } from './folder-links.ts'
import { forgetGroup, signalGroup, trackGroup } from './leftovers.ts'
import { CORE_ROOT, createNextApp } from './next-app.ts'
import { nextRootOf } from './next-cells.ts'
import { noteNextCrash } from './next-crash.ts'
import { nextCommand, nextEnvironment, PACKAGE_ROOT } from './next-process.ts'
import { layerAtoms } from './s3-used-atoms.ts'

const TSCONFIG = {
  compilerOptions: {
    target: 'ES2022',
    lib: ['dom', 'esnext'],
    allowJs: true,
    skipLibCheck: true,
    strict: false,
    noEmit: true,
    incremental: true,
    module: 'esnext',
    esModuleInterop: true,
    moduleResolution: 'bundler',
    resolveJsonModule: true,
    isolatedModules: true,
    jsx: 'react-jsx',
    plugins: [{ name: 'next' }],
  },
  include: ['next-env.d.ts', '**/*.ts', '**/*.tsx'],
}

/**
 * Makes the app a TypeScript one. Next.js installs what it does not find, so it is all linked.
 */
function useTypeScript(app: NextApp, exclude: readonly string[]): void {
  app.delete('jsconfig.json')
  app.write({
    'tsconfig.json': JSON.stringify({ ...TSCONFIG, exclude: ['node_modules', ...exclude] }),
    'lib/one.ts': 'export const one: number = 1\n',
  })
  const packages = {
    typescript: 'node_modules/typescript',
    '@types/node': 'node_modules/@types/node',
    '@types/react': '../base-ui/node_modules/@types/react',
  }
  for (const [name, from] of Object.entries(packages)) {
    install(app, 'node_modules', name, path.join(PACKAGE_ROOT, from))
  }
}

/**
 * Links a package into a `node_modules` of the app, by its real path, as pnpm does.
 */
function install(app: NextApp, modules: string, name: string, from: string): void {
  linkToFolder(app.dir, `${modules}/${name}`, path.relative(app.dir, realpathSync(from)))
}

/**
 * The text of `next.config.mjs`, with the wrapper or without it.
 */
function configText({ transpiled = [] }: LoopingProject, isPlain: boolean): string {
  const config = JSON.stringify(transpiled.length === 0 ? {} : { transpilePackages: transpiled })
  if (isPlain) return `export default ${config}\n`
  return `import { withNave } from '@navecss/prune'\n\nexport default withNave(${config})\n`
}

/**
 * Creates the app of `project` on the cell's Next.js, each of its links checked. A plain one has
 * neither `withNave()` nor its PostCSS plugin.
 */
export async function createLoopingApp(
  cell: Cell,
  project: LoopingProject,
  { isPlain = false }: { readonly isPlain?: boolean } = {},
): Promise<NextApp> {
  const app = createNextApp(configText(project, isPlain), { nextRoot: await nextRootOf(cell) })
  app.write({ ...project.files })
  if (isPlain) {
    app.write({
      'postcss.config.mjs': "export default { plugins: { '@navecss/core/postcss': {} } }\n",
    })
  }
  const { installedIn = [], isTypeScript = false } = project
  for (const folder of installedIn) {
    install(app, `${folder}/node_modules`, '@navecss/core', CORE_ROOT)
    install(app, `${folder}/node_modules`, 'react', path.join(app.nextRoot, '../react'))
  }
  if (isTypeScript !== false) {
    useTypeScript(app, isTypeScript === 'without-private' ? ['app/_p'] : [])
  }
  linkFolders(app.dir, project.links)
  for (const [place, target] of Object.entries(project.links)) checkLink(app.dir, place, target)
  return app
}

/**
 * How long a build may take. It tells one that never ends from one that does, and is no budget.
 */
const LIMIT_MS = 180_000

/**
 * The memory a build gets: one that follows a loop takes all there is, and takes long to fill more.
 */
const MEMORY = '--max-old-space-size=3000'

export interface LimitedRun extends Run {
  /**
   * Whether the build was ended at the limit.
   */
  readonly isLate: boolean
}

/**
 * Builds the app, the id of an earlier build deleted first. The build and the workers it starts are
 * ended together at the limit.
 */
export function buildWithLimit(app: NextApp, cell: Cell): Promise<LimitedRun> {
  rmSync(path.join(app.dir, '.next/BUILD_ID'), { force: true })
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, nextCommand(['build', ...cell.flags], app.nextRoot), {
      cwd: app.dir,
      env: { ...nextEnvironment(), NODE_OPTIONS: MEMORY },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    const { pid } = child
    if (pid !== undefined) trackGroup(pid)
    let isLate = false
    const timer = setTimeout(() => {
      isLate = true
      if (pid !== undefined) signalGroup(pid, 'SIGKILL')
    }, LIMIT_MS)
    let output = ''
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.once('error', reject)
    // What the build left running would hold its output open.
    child.once('exit', () => {
      if (pid === undefined) return
      signalGroup(pid, 'SIGKILL')
      forgetGroup(pid)
    })
    child.once('close', (code, signal) => {
      clearTimeout(timer)
      noteNextCrash(output)
      resolve({ code, isLate, output, signal })
    })
  })
}

/**
 * What a build left.
 */
export interface BuildResult {
  readonly atoms: readonly string[]
  readonly code: number | null
  readonly hasBuildId: boolean
  readonly isLate: boolean
  /**
   * The routes of its pages, without those Next.js adds.
   */
  readonly routes: readonly string[]
}

const inOrder = (names: readonly string[]): string[] => names.toSorted((a, b) => a.localeCompare(b))

/**
 * The routes the manifest of the App Router lists.
 */
function builtRoutes(app: NextApp): string[] {
  const manifest = path.join(app.dir, '.next/server/app-paths-manifest.json')
  if (!existsSync(manifest)) return []
  const pages = Object.keys(JSON.parse(readFileSync(manifest, 'utf8')) as object)
  return pages
    .filter((page) => !page.startsWith('/_'))
    .map((page) => page.replace(/\/page$/u, '') || '/')
}

/**
 * What the build left, and how it ended.
 */
export function resultOf(app: NextApp, { code, isLate }: LimitedRun): BuildResult {
  return {
    code,
    isLate,
    atoms: layerAtoms(app.builtCss()),
    hasBuildId: existsSync(path.join(app.dir, '.next/BUILD_ID')),
    routes: inOrder(builtRoutes(app)),
  }
}

/**
 * What a build that passed left: the atoms and the routes.
 */
export function passedWith(
  atoms: readonly string[],
  routes: readonly string[] = ['/', '/shop'],
): BuildResult {
  return {
    code: 0,
    isLate: false,
    atoms: inOrder(atoms),
    hasBuildId: true,
    routes: inOrder(routes),
  }
}
