/**
 * The projects on disk that only the webpack rows lay out. Not a test file and registers no tests.
 */
import { symlinkSync } from 'node:fs'
import path from 'node:path'

import type { Project } from './project.ts'

import { linkToFolder } from './folder-links.ts'
import { makeProject } from './plugin-fixtures.ts'

export const KEPT = 'node_modules/.pnpm/x@1.0.0/node_modules/x'

/**
 * Lays out a package below `node_modules/.pnpm/` with a link that loops, and a link to it.
 */
export function loopInStore(name: string): string {
  const kept = `node_modules/.pnpm/${name.replace('/', '+')}@1.0.0/node_modules/${name}`
  const { dir } = makeProject({ [`${kept}/lib/index.js`]: '' })
  linkToFolder(dir, `node_modules/${name}`, kept)
  linkToFolder(dir, `${kept}/lib/back`, kept)
  return dir
}

/**
 * Lays out packages in `node_modules`, real folders, that each hold a link to itself.
 */
export function loopsInPackages(): string {
  const packages = ['x', '@s/y', 'x/node_modules/z']
  const { dir } = makeProject(
    Object.fromEntries(packages.map((name) => [`node_modules/${name}/index.js`, ''])),
  )
  for (const name of packages) {
    linkToFolder(dir, `node_modules/${name}/back`, `node_modules/${name}`)
  }
  return dir
}

/**
 * Lays out `node_modules/x`, a real folder that holds a link to itself, and `tools/pkg`, a link
 * to it.
 */
export function packageBehindLink(): Project {
  const project = makeProject({
    'node_modules/x/package.json': '{"name":"x","version":"1.0.0"}',
    'tools/note.txt': '',
  })
  linkToFolder(project.dir, 'tools/pkg', 'node_modules/x')
  linkToFolder(project.dir, 'node_modules/x/back', 'node_modules/x')
  return project
}

/**
 * Lays out `node_modules/x` with a link that loops, and `vendor`, a link to a link to
 * `node_modules/`. The search meets `node_modules/` by its own path first.
 */
export function packagesBehindLink(): string {
  const { dir } = makeProject({ 'node_modules/x/index.js': '', 'tools/note.txt': '' })
  linkToFolder(dir, 'node_modules/x/back', 'node_modules/x')
  linkToFolder(dir, 'tools/modules', 'node_modules')
  symlinkSync('tools/modules', path.join(dir, 'vendor'))
  return dir
}

/**
 * Lays out a folder that is reached through a link to a link, and holds a link whose text leads
 * elsewhere from the path webpack reads the folder at than from the folder itself: to a loop above
 * the project from the first, and nowhere from the second.
 */
export function linkReadElsewhere(): string {
  // Below the scratch directory, so that the folder beside the project is in it too.
  const { dir } = makeProject(
    {
      'deep/er/pkg/note.txt': '',
      'tools/note.txt': '',
      '../beside/note.txt': '',
    },
    'apps/web',
  )
  linkToFolder(dir, '../beside/back', '../beside')
  linkToFolder(dir, 'tools/hop', 'deep/er/pkg')
  symlinkSync('tools/hop', path.join(dir, 'vendor'))
  symlinkSync('../../../beside', path.join(dir, 'deep/er/pkg/next'))
  return dir
}

/**
 * Lays out a package below `node_modules/.pnpm/` with a folder `lib/`, a link to the package in
 * `node_modules/`, and an empty `vendor/`.
 */
export function packageInStore(): string {
  const { dir } = makeProject({ [`${KEPT}/lib/index.js`]: '', 'vendor/note.txt': '' })
  linkToFolder(dir, 'node_modules/x', KEPT)
  return dir
}
