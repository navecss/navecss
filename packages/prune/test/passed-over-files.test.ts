/**
 * Files whose extension neither of Next.js's bundlers tries (`.cjs`, `.mts` and `.cts`), ahead of
 * the file both take: the plugin reads the one they take. It reads the other too, since an app's own
 * list of extensions can have a bundler take that one.
 */
import { rmSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { createResolver } from '../src/resolve.ts'
import { scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

const PASSED_OVER = ['.cjs', '.mts', '.cts']

/**
 * The files `specifier` gives, written in `app/page.tsx` of a project that holds an empty module at
 * each of `modules`.
 */
function filesOf(
  specifier: string,
  modules: readonly string[],
  compilerOptions: object = {},
): string[] {
  const project = make({
    ...Object.fromEntries(modules.map((name) => [name, ''])),
    'tsconfig.json': JSON.stringify({ compilerOptions }),
  })
  rmSync(path.join(project.dir, 'jsconfig.json'), { force: true })
  const { files } = createResolver(project.dir, ['production']).resolve(
    path.join(project.dir, 'app/page.tsx'),
    specifier,
    false,
  )
  return files
    .map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
    .toSorted((a, b) => a.localeCompare(b))
}

const EXACT = { paths: { kit: ['./gen/kit', './lib/kit'] } }
const WILDCARD = { paths: { '@/*': ['./gen/*', './lib/*'] } }

describe.each(PASSED_OVER)(
  'AC-nextjs-used-atoms-04: a %s file ahead of the file both bundlers take',
  (extension) => {
    it.each([
      { choice: 'the second target of an alias', specifier: 'kit', options: EXACT },
      { choice: 'the second target of a wildcard alias', specifier: '@/kit', options: WILDCARD },
    ])('gives $choice too', ({ specifier, options }) => {
      const files = [`gen/kit${extension}`, 'lib/kit.js']
      expect(filesOf(specifier, files, options)).toEqual(files)
    })

    it('gives the second target when the first is a directory with such an index file', () => {
      const files = [`gen/kit/index${extension}`, 'lib/kit.js']
      expect(filesOf('kit', files, EXACT)).toEqual(files)
    })

    it('gives the package an alias with no other target leaves the import to', () => {
      const files = [`gen/kit${extension}`, 'node_modules/kit/index.js']
      expect(filesOf('kit', files, { paths: { kit: ['./gen/kit'] } })).toEqual(files)
    })

    it('gives the package beside such a file under baseUrl', () => {
      const files = ['node_modules/kit/index.js', `src/kit${extension}`]
      expect(filesOf('kit', files, { baseUrl: './src' })).toEqual(files)
    })

    it('gives the index file of the directory beside it', () => {
      const files = [`ui/card${extension}`, 'ui/card/index.js']
      expect(new Set(filesOf('../ui/card', files))).toEqual(new Set(files))
    })

    it('gives both files of the second target that a list of extensions can pick', () => {
      const files = [`gen/kit${extension}`, 'lib/kit.ts', 'lib/kit.tsx']
      expect(filesOf('kit', files, EXACT)).toEqual(files)
    })

    it('gives that file alone when an import names it with its extension', () => {
      const files = [`gen/kit${extension}`, 'lib/kit.js']
      expect(filesOf(`../gen/kit${extension}`, files)).toEqual([files[0]])
    })

    it('gives such an index file of a directory named like a JavaScript file, beside the TypeScript file of that name', () => {
      const files = ['ui/card.ts', `ui/card.js/index${extension}`]
      expect(new Set(filesOf('../ui/card.js', files))).toEqual(new Set(files))
    })

    it('gives that file alone when nothing else answers', () => {
      expect(filesOf('kit', [`gen/kit${extension}`], EXACT)).toEqual([`gen/kit${extension}`])
    })
  },
)

describe('AC-nextjs-used-atoms-04: a file both bundlers try ahead of a later choice', () => {
  it.each(['.tsx', '.ts', '.jsx', '.js', '.mjs'])('gives a %s file alone', (extension) => {
    const files = [`gen/kit${extension}`, 'lib/kit.js']
    expect(filesOf('kit', files, EXACT)).toEqual([files[0]])
  })
})
