/**
 * Resolving an import of an entry file reached through a symbolic link, its own or that of a folder
 * it is in. The graph reads that file once, at its real path, and an import in it is looked for in
 * the file's own folder and in the folder of every place it is reached at. A link to a file whose
 * name the graph does not read is not one of these: it is read at the link.
 */
import type { Resolution, Resolver } from './resolve.ts'

const distinct = (lists: readonly (readonly string[])[]): string[] => [...new Set(lists.flat())]

/**
 * What an import resolves to when it is looked for in several folders: every file any of them
 * finds, those of the first folder first.
 */
function together(found: readonly Resolution[]): Resolution {
  const files = distinct(found.map((resolution) => resolution.files))
  return {
    files,
    filesInMode: distinct(found.map((resolution) => resolution.filesInMode)),
    isBuiltin: files.length === 0 && found.some((resolution) => resolution.isBuiltin),
    isConfigCause: files.length === 0 && found.some((resolution) => resolution.isConfigCause),
  }
}

/**
 * The resolver, for a project where entries are reached through links. Both bundlers resolve an
 * import from the real file's folder. The links' folders are asked too: Next.js gives `next` and
 * `react` to a file with no `node_modules` above it, which only the link's folder finds, and
 * webpack can be told to resolve from the link alone. Every file found is read, so no atom of the
 * one the bundler takes is missed.
 * @param resolver The project's resolver.
 * @param linkedFrom The entries reached through a link, by the file each leads to.
 */
export function linkedResolver(
  resolver: Resolver,
  linkedFrom: ReadonlyMap<string, readonly string[]>,
): Resolver {
  return {
    configProblems: resolver.configProblems,
    resolve(importer, specifier, isRequire) {
      const links = linkedFrom.get(importer)
      if (links === undefined) return resolver.resolve(importer, specifier, isRequire)
      return together(
        [importer, ...links].map((from) => resolver.resolve(from, specifier, isRequire)),
      )
    },
  }
}
