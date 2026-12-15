/**
 * A module worker is bundled by a build of its own, which runs the plugins of `worker.plugins`
 * and none of the build's. The code it ships is code the build reads, so the plugin adds this one:
 * it reads each module of that build as a module of the client environment, into the state the
 * build's own plugins share, and reports nothing itself (its problems are reported once, with
 * the rest, when the build ends), except that a worker's import of `cx` through an alias, and its
 * `createRequire()` take of a module of a package that uses Nave, fail its own build, since no
 * later step sees the worker's module graph.
 */
import type {
  RenderContext,
  TransformContext,
  TransformMeta,
  TransformResultLike,
} from './vite-types.ts'
import type { UsedContext } from './vite-used.ts'

import { recordModule } from './vite-collect-module.ts'
import { isReadable } from './vite-collect-plugin.ts'
import { createRequireConsumerLines } from './vite-create-require-consumers.ts'
import { checkCxImporters } from './vite-cx-importers.ts'
import { applyEdits } from './vite-rewrite-edit.ts'
import { isUsed } from './vite-used.ts'

export interface NaveWorkerPlugin {
  readonly name: 'nave:collect-worker'
  readonly enforce: 'post'
  transform(
    this: TransformContext,
    code: string,
    id: string,
    meta?: TransformMeta,
  ): Promise<TransformResultLike | undefined>
  buildEnd(this: RenderContext, error?: unknown): Promise<void>
}

/**
 * The plugin a worker's build runs: `worker.plugins` returns it, in a build only (the dev server
 * serves a worker's modules through the plugins of the dev server itself).
 */
export function workerCollectPlugins(context: UsedContext): () => NaveWorkerPlugin[] {
  const plugin: NaveWorkerPlugin = {
    name: 'nave:collect-worker',
    enforce: 'post',

    async transform(code, id, meta) {
      if (!isReadable(context, id)) return
      const record = await recordModule(context, this, { code, id, moduleType: meta?.moduleType })
      if (record?.edits) return applyEdits(code, id, record.edits)
    },

    async buildEnd(error) {
      if (error || !isUsed(context) || context.command !== 'build') return
      await checkCxImporters(this, context, await createRequireConsumerLines(this, context))
    },
  }
  return () => (context.command === 'build' ? [plugin] : [])
}
