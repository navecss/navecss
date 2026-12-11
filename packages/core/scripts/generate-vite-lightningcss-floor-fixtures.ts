/**
 * Generates the CSS the real-browser check of the Vite plugin's floor under Lightning CSS needs,
 * GITIGNORED and regenerated before every `test:browser` run (never committed, same treatment as
 * `dist/` and the other generated fixtures beside it).
 *
 * Node-only, deliberately: a browser test cannot run `vite build`. This builds one stylesheet,
 * a directive written after a nested rule and a declaration, with the real plugin three ways:
 * under `'lightningcss'` with neither target key set (the plugin sets the floor), under the
 * default transformer with neither key set (the parity case), and under `'lightningcss'` at
 * Vite's previous default targets, stated explicitly (the lowered case). It hands the browser
 * test each build's CSS text through a `?raw` import.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, type InlineConfig } from 'vite'

import { navePlugin } from '../src/vite.ts'
import { assertLowered, OLD, OLD_LC } from '../test/helpers/previous-targets.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FIXTURES_DIR = path.resolve(HERE, '../test/browser/fixtures')
const SOURCE = '.a { &:hover { color: red; } display: grid; @nave block; }\n'

/**
 * The CSS a build of the one-stylesheet app in `root` writes, with `extra` added to its config.
 */
async function cssOf(root: string, extra: InlineConfig): Promise<string> {
  const result = await build({
    root,
    cacheDir: path.join(root, '.vite'),
    configFile: false,
    logLevel: 'silent',
    plugins: [navePlugin()],
    ...extra,
    build: { write: false, ...extra.build },
  })
  const outputs = (Array.isArray(result) ? result : [result]) as unknown as {
    output: { fileName: string; source?: string }[]
  }[]
  const css = outputs
    .flatMap((o) => o.output)
    .filter((o) => o.fileName.endsWith('.css'))
    .map((o) => o.source)
    .join('\n')
  if (css.trim() === '') throw new Error('the Vite build wrote no CSS, so there is no fixture')
  return css
}

const root = mkdtempSync(path.join(HERE, '..', '.nave-vite-fixture-'))
try {
  mkdirSync(path.join(root, 'src'))
  writeFileSync(
    path.join(root, 'index.html'),
    '<!doctype html><script type="module" src="/src/main.js"></script>',
  )
  writeFileSync(path.join(root, 'src/main.js'), "import './app.css'")
  writeFileSync(path.join(root, 'src/app.css'), SOURCE)
  const builds = {
    'vite-lightningcss-floor.css': await cssOf(root, { css: { transformer: 'lightningcss' } }),
    'vite-postcss-floor.css': await cssOf(root, {}),
    'vite-lightningcss-previous.css': await cssOf(root, {
      build: { cssTarget: OLD },
      css: { transformer: 'lightningcss', lightningcss: { targets: OLD_LC } },
    }),
  }
  assertLowered(builds['vite-lightningcss-previous.css'], 'vite-lightningcss-previous.css')
  mkdirSync(FIXTURES_DIR, { recursive: true })
  for (const [name, css] of Object.entries(builds)) {
    writeFileSync(path.join(FIXTURES_DIR, name), css, 'utf8')
  }
  console.log('✓ Generated the Vite floor fixtures under Lightning CSS in test/browser/fixtures/')
} finally {
  rmSync(root, { force: true, recursive: true })
}
