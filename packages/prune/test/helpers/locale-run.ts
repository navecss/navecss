/**
 * Run as a process of its own, since Node.js reads the machine's locale once, when it starts:
 * `node locale-run.ts write|check <dir>`. `write` runs the plugin over the project at `<dir>`.
 * Both then print, as JSON, the locale Node.js sorts in, the record on disk and what the check
 * after a build says of it.
 */
import type { Project } from './project.ts'

import { staleMessage } from '../../src/stale.ts'
import { recordOf, runPlugin } from './project.ts'

const [mode, dir = ''] = process.argv.slice(2)
const project = { dir } as Project
if (mode === 'write') await runPlugin(project)
const record = recordOf(project)
const stale = staleMessage({ dir, cache: '.next/cache', options: {}, record })
const { locale } = new Intl.Collator().resolvedOptions()
process.stdout.write(JSON.stringify({ locale, record: JSON.stringify(record), stale }))
