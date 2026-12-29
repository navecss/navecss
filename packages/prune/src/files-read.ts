/**
 * The files a run of the plugin read, with the digest of each: what the record keeps and what the
 * bundler is told.
 */
import { readFileSync } from 'node:fs'

import type { Graph } from './graph-types.ts'
import type { Handoff } from './handoff.ts'

import { configFilesIn } from './config-files.ts'
import { digestOf } from './digest.ts'
import { extendFileIn } from './extend.ts'
import { isDevelopmentRun } from './phase.ts'

/**
 * The digest of a file's text, or of nothing when it cannot be read.
 */
function digestFileSafely(file: string): string {
  try {
    return digestOf(readFileSync(file))
  } catch {
    return digestOf('')
  }
}

/**
 * The files the plugin read: the graph's, the files that steered its resolution (the resolver's
 * config files, the `package.json` files), the config files and a path-valued `extend` module.
 */
export function filesRead(handoff: Handoff, graph: Graph): Map<string, string> {
  const files = new Map(graph.files)
  const extendFile = extendFileIn(handoff.options, handoff.dir)
  const read = [
    ...graph.inputs.files,
    ...graph.inputs.configManifests,
    ...configFilesIn(handoff.dir),
    ...(extendFile === undefined ? [] : [extendFile]),
  ]
  for (const file of read) files.set(file, digestFileSafely(file))
  return files
}

/**
 * The files of `files`, which the plugin read, that the bundler is told of. `next dev` on webpack
 * reads the config only as it starts, so an edit to the `package.json` of a package the config
 * extends leaves its page on the component it had. It is not told of a file read only for that, or
 * it would build the stylesheet again for a component the page does not have.
 */
export function filesToDeclare(
  handoff: Handoff,
  { files: ofGraph, inputs }: Graph,
  files: ReadonlyMap<string, string>,
): Iterable<string> {
  const isWebpackDevelopment = handoff.isBundlerDir === true && isDevelopmentRun(handoff)
  if (!isWebpackDevelopment) return files.keys()
  const untold = inputs.configManifests.difference(inputs.files).difference(ofGraph)
  return files.keys().filter((file) => !untold.has(file))
}
