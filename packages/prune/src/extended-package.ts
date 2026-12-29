/**
 * How a package that a config extends is found, as inputs of the plugin's read.
 */
import { existsSync, realpathSync, statSync } from 'node:fs'
import path from 'node:path'

import type { ExtendedConfig } from './config-chain.ts'
import type { ResolutionInputs } from './resolution-inputs.ts'

import { packagePlaces } from './package-places.ts'
import { packageNameOfSpecifier } from './packages.ts'
import { isDependencyPath } from './source-files.ts'

/**
 * Notes the `package.json` that says which file is the config of the package at `found`: the one of
 * the package, and the one of the directory `inside` it that the `extends` value names.
 *
 * Each is noted by its real path, and that of an installed package by its path through the link in
 * `node_modules` too: an upgrade moves the link and edits nothing, and Turbopack sees that only in
 * what the path through the link holds. A workspace package is edited in place and is noted by its
 * real path alone, because Linux reports an edit in a directory under one path: with the link
 * declared here, the page would never hear of the edit.
 */
function noteManifests(inputs: ResolutionInputs, found: string, inside: string): void {
  const isInstalled = isDependencyPath(realpathSync(found))
  const holders = new Set([found, path.join(found, inside)])
  for (const holder of holders) {
    if (statSync(holder, { throwIfNoEntry: false })?.isDirectory() !== true) continue
    if (isInstalled) inputs.configManifests.add(path.join(holder, 'package.json'))
    // Noted when it is not there too: one created later can name another file.
    const manifest = path.join(realpathSync(holder), 'package.json')
    inputs.configManifests.add(existsSync(manifest) ? realpathSync(manifest) : manifest)
  }
}

/**
 * Notes how the package that an `extends` value names was found: each place it was looked for,
 * there or not, since installing it changes what the config extends, and what says which file of it
 * is the config. A package that gives no config is passed over for one further up, and can give one
 * later, so every one up to the package that holds the config is noted.
 */
export function noteExtendedPackage(inputs: ResolutionInputs, extended: ExtendedConfig): void {
  const { value, file } = extended
  const name = packageNameOfSpecifier(value)
  for (let { directory } = extended; ;) {
    const { found, looked } = packagePlaces(directory, name)
    for (const place of looked) inputs.links.add(place)
    if (found === undefined) return
    noteManifests(inputs, found, value.slice(name.length))
    if (file?.startsWith(`${realpathSync(found)}${path.sep}`) === true) return
    const holder = found.slice(0, -path.join('node_modules', name).length)
    directory = path.dirname(holder)
    if (directory === holder) return
  }
}
