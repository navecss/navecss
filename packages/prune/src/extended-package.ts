/**
 * How a package that a config extends is found, as inputs of the plugin's read.
 */
import { existsSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

import type { ResolutionInputs } from './resolution-inputs.ts'

import { packagePlaces } from './package-places.ts'
import { packageNameOfSpecifier } from './packages.ts'
import { isDependencyPath } from './source-files.ts'

/**
 * Notes how the package that the `extends` value `specifier` names was found from a config in
 * `directory`: each place it was looked for, there or not, since installing it changes what the
 * config extends, and the `package.json` that says which file it is, of the package and of the
 * directory in it that the value names.
 *
 * Each `package.json` is noted by its real path, and that of an installed package by its path
 * through the link in `node_modules` too: an upgrade moves the link and edits nothing, and
 * Turbopack sees that only in what the path through the link holds. A workspace package is edited
 * in place and is noted by its real path alone, because Linux reports an edit in a directory under
 * one path: with the link declared here, the page would never hear of the edit.
 */
export function noteExtendedPackage(
  inputs: ResolutionInputs,
  directory: string,
  specifier: string,
): void {
  const name = packageNameOfSpecifier(specifier)
  const { found, looked } = packagePlaces(directory, name)
  for (const place of looked) inputs.links.add(place)
  if (found === undefined) return
  const isInstalled = isDependencyPath(realpathSync(found))
  const holders = new Set([found, path.join(found, specifier.slice(name.length))])
  for (const holder of holders) {
    if (statSync(holder, { throwIfNoEntry: false })?.isDirectory() !== true) continue
    if (isInstalled) inputs.configManifests.add(path.join(holder, 'package.json'))
    // Noted when it is not there too: one created later can name another file.
    const manifest = path.join(realpathSync(holder), 'package.json')
    inputs.configManifests.add(existsSync(manifest) ? realpathSync(manifest) : manifest)
  }
}
