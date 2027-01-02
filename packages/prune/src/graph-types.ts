/**
 * What the import-graph reader takes and what it returns.
 */
import type { LocatedProblem } from '@navecss/core/collect'

import type { SelectedDirectory } from './entries.ts'
import type { Place } from './lines.ts'
import type { ResolutionInputs } from './resolution-inputs.ts'
import type { Mode } from './resolve.ts'

export interface GraphOptions {
  readonly dir: string
  readonly keep: readonly string[]
  readonly keepFor: Readonly<Record<string, readonly string[]>>
  readonly cxModules: readonly string[]
  /**
   * The names of the consumer's own atoms, which have no class.
   */
  readonly ownAtoms: ReadonlySet<string>
  /**
   * The modes whose files count for problems; files are read for atoms under both.
   */
  readonly modes: readonly Mode[]
  /**
   * The config's `pageExtensions`, matched beside the default extensions to find the entries.
   */
  readonly pageExtensions?: readonly string[]
  /**
   * The config's `typescript.tsconfigPath`, absent when it sets none.
   */
  readonly tsconfigPath?: string
  /**
   * The config's `transpilePackages`, absent when it sets none.
   */
  readonly transpilePackages?: readonly string[]
}

export interface Graph {
  /**
   * The built-in atoms the files name: `cx()` calls and classes written whole.
   */
  readonly atoms: Set<string>
  readonly problems: LocatedProblem[]
  /**
   * Content digest of every file read, by absolute path.
   */
  readonly files: Map<string, string>
  /**
   * The Markdown and MDX files met, absolute, not read.
   */
  readonly markdown: Set<string>
  readonly directories: SelectedDirectory[]
  /**
   * The folders of `app/` and `pages/` reached through a symbolic link, with the real path of each.
   */
  readonly linkedFolders: Map<string, string>
  /**
   * The stylesheets the build can still hold, absolute: the ones the code imports, and every one
   * an `@import` or a `composes ... from` reaches from those.
   */
  readonly stylesheets: Set<string>
  /**
   * The stylesheets met that could not be read as CSS (unreadable, refused by the CSS parser, or
   * Sass), absolute: what they import is not known.
   */
  readonly unreadStylesheets: Set<string>
  /**
   * For each stylesheet read as CSS, the URLs it names in an `@import` or a `composes ... from`, and
   * the stylesheets each was found at, absolute: none when it leads nowhere or out of the project.
   * What it names in a form that is not followed is there as written, in place of a URL, with none.
   */
  readonly stylesheetImports: Map<string, ReadonlyMap<string, readonly string[]>>
  /**
   * The entries that are not the Pages Router's, absolute.
   */
  readonly appEntries: Set<string>
  /**
   * The source files that import a stylesheet of core's, and the files of a kind that may bring in
   * CSS and that the graph does not read, absolute.
   */
  readonly mayLoadNave: Set<string>
  /**
   * What the resolution of the files' imports depended on besides the files themselves.
   */
  readonly inputs: ResolutionInputs
  /**
   * For each file read, the files it imports (core's own left out), absolute.
   */
  readonly edges: Map<string, Set<string>>
  /**
   * The edges the build's mode follows: a file read in the build's mode, and the files among those
   * it imports that a condition set of that mode finds, absolute.
   */
  readonly inModeEdges: Map<string, Set<string>>
  /**
   * The files that call `cx.dynamic()`, absolute.
   */
  readonly dynamicFiles: Set<string>
  /**
   * The packages under `node_modules` that call `cx.dynamic()` in a file a `pages/` entry
   * reaches.
   */
  readonly pagesDynamicPackages: Set<string>
}

/**
 * What is known of the file being read.
 */
export interface FileFacts {
  readonly code: string
  readonly file: string
  readonly rel: string
  readonly pkg: string | undefined
  readonly place: (offset: number) => Place
  readonly isInMode: boolean
  /**
   * The file's problems, which count when the build's mode reaches the file.
   */
  readonly problems: LocatedProblem[]
  /**
   * The problems a `keepFor` entry stands in for, set aside to be judged by who takes the `cx`
   * the file gives out.
   */
  readonly suppressed: LocatedProblem[]
}
