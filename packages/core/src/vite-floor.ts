/**
 * Nave's browser floor as the Vite plugin's default CSS target. A build that states no CSS target
 * gets the floor: each environment's `build.cssTarget` when neither it nor `build.target` is set
 * (`build.target` is what Vite derives the CSS target from), and `css.lightningcss.targets` when it
 * is unset. A target the project states is kept as it is, and `vite build` warns once when one is
 * below the floor, naming the config key each low value was written in.
 */
import type { LoggerLike } from './vite-types.ts'

import { FLOOR_LIGHTNINGCSS, FLOOR_VITE } from './browser-floor.ts'
import { isCssTargetBelow, isLightningTargetsBelow } from './vite-floor-below.ts'
import { floorWarning } from './vite-floor-message.ts'

interface TargetKeys {
  readonly cssTarget?: unknown
  readonly target?: unknown
}

interface ConfigLike {
  readonly build?: TargetKeys
  readonly environments?: Readonly<Record<string, { readonly build?: TargetKeys } | undefined>>
  readonly css?: { readonly lightningcss?: { readonly targets?: unknown } }
}

interface FloorResolvedConfig {
  readonly command: string
  readonly inlineConfig?: object
  readonly logger: LoggerLike
  readonly environments?: Readonly<Record<string, { readonly build?: TargetKeys } | undefined>>
  readonly build?: TargetKeys
  readonly css?: { readonly lightningcss?: { targets?: unknown }; readonly transformer?: string }
}

export interface NaveFloorHooks {
  readonly config: {
    handler(config: ConfigLike): object | undefined
    readonly order: 'post'
  }
  readonly configEnvironment: {
    handler(name: string, options: { readonly build?: TargetKeys }): object | undefined
    readonly order: 'post'
  }
  configResolved(config: FloorResolvedConfig): void
}

/**
 * What the project stated, before the floor was filled in: the top-level keys, and each
 * environment's own, either written under `environments` or seen by its `configEnvironment` hook.
 */
interface Stated {
  top: TargetKeys
  written: Readonly<Record<string, TargetKeys>>
  seen: Map<string, TargetKeys>
}

/**
 * The keys an environment stated itself: those written under `environments.<name>`, or, for one a
 * plugin configured, those its hook saw that the top level does not hold.
 */
function ownKeys(stated: Stated, name: string): TargetKeys {
  const written = stated.written[name] ?? {}
  const seen = stated.seen.get(name) ?? {}
  const { top } = stated
  return {
    cssTarget: written.cssTarget ?? (top.cssTarget === undefined ? seen.cssTarget : undefined),
    target: written.target ?? (top.target === undefined ? seen.target : undefined),
  }
}

/**
 * The config paths the low CSS target of the environment `name` was written in.
 */
function lowPathsOf(stated: Stated, name: string): string[] {
  const own = ownKeys(stated, name)
  const { top } = stated
  const prefix = `environments.${name}.`
  if (own.cssTarget !== undefined || top.cssTarget !== undefined) {
    const paths = [
      ...(isCssTargetBelow(top.cssTarget) ? ['build.cssTarget'] : []),
      ...(isCssTargetBelow(own.cssTarget) ? [`${prefix}build.cssTarget`] : []),
    ]
    if (paths.length > 0) return paths
    return [own.cssTarget === undefined ? 'build.cssTarget' : `${prefix}build.cssTarget`]
  }
  if (own.target !== undefined) return [`${prefix}build.target`]
  return [top.target === undefined ? 'build.cssTarget' : 'build.target']
}

/**
 * Every config path of `config` that holds a CSS target below the floor, each once, in order.
 */
function lowPaths(stated: Stated, config: FloorResolvedConfig): string[] {
  const paths = Object.entries(config.environments ?? {})
    .filter(([, options]) => isCssTargetBelow(options?.build?.cssTarget))
    .flatMap(([name]) => lowPathsOf(stated, name))
  const isLightningBelow =
    config.css?.transformer === 'lightningcss' &&
    isLightningTargetsBelow(config.css.lightningcss?.targets)
  return [...new Set([...paths, ...(isLightningBelow ? ['css.lightningcss.targets'] : [])])]
}

/**
 * The invocations that have warned, by the config object the host was handed. A builder that
 * resolves each environment's config apart loads the config file again for each, so one
 * `vite build` can run several `navePlugin()` calls, and when Vite bundles the plugin into the
 * config, several copies of this module; they all find the one set through the global registry.
 */
const WARNED_KEY = Symbol.for('@navecss/core/vite: invocations warned below the floor')
const registry = globalThis as { [WARNED_KEY]?: WeakSet<object> }
const warnedInvocations = (registry[WARNED_KEY] ??= new WeakSet<object>())

/**
 * The hooks that set the floor and warn below it. One set serves one `navePlugin()` call. It warns
 * once per invocation, the config object the host was handed: however many times the host resolves
 * it (Astro resolves one object for each stage of its build) and however many calls it loads, and
 * once again for each further build, whether it loads its config afresh or reuses this call. A host
 * that hands no config object gets one warning from this call.
 */
export function createFloorHooks(): NaveFloorHooks {
  const stated: Stated = { top: {}, written: {}, seen: new Map() }
  const ownInvocation = {}
  return {
    config: {
      order: 'post',
      handler(config) {
        stated.top = { cssTarget: config.build?.cssTarget, target: config.build?.target }
        stated.written = Object.fromEntries(
          Object.entries(config.environments ?? {}).map(([name, options]) => [
            name,
            { cssTarget: options?.build?.cssTarget, target: options?.build?.target },
          ]),
        )
        if (config.css?.lightningcss?.targets !== undefined) return
        return { css: { lightningcss: { targets: { ...FLOOR_LIGHTNINGCSS } } } }
      },
    },
    configEnvironment: {
      order: 'post',
      handler(name, options) {
        const keys = { cssTarget: options.build?.cssTarget, target: options.build?.target }
        stated.seen.set(name, keys)
        if (keys.cssTarget !== undefined || keys.target !== undefined) return
        return { build: { cssTarget: [...FLOOR_VITE] } }
      },
    },
    configResolved(config) {
      if (config.command !== 'build') return
      const invocation = config.inlineConfig ?? ownInvocation
      if (warnedInvocations.has(invocation)) return
      const paths = lowPaths(stated, config)
      if (paths.length === 0) return
      warnedInvocations.add(invocation)
      config.logger.warn(floorWarning(paths))
    },
  }
}
