/**
 * AC-used-atoms-52 row 61 for how two paths are compared: one comparison serves a directory and a
 * file, folds the separators only where a backslash is one (it is a legal character of a file
 * name on POSIX), and folds the case of a drive letter wherever a drive letter can be.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { isSameDirectory } from '../src/vite-consumer-packages.ts'
import { isSamePath } from '../src/vite-required-file.ts'

describe('AC-used-atoms-52 - row 61: two file paths are the same file', () => {
  it('a path on a drive written in the other letter case, with other separators, is the same one', () => {
    expect(isSamePath('c:/a/x.js', String.raw`C:\a\x.js`, path.win32)).toBe(true)
    expect(isSamePath('c:/a/x.js', 'C:/a/y.js', path.win32)).toBe(false)
  })

  it('a path written with forward slashes is the one written with backslashes on Windows', () => {
    expect(isSamePath('C:/a/x.js', String.raw`C:\a\x.js`, path.win32)).toBe(true)
  })

  it('a backslash is a character of the name on POSIX, not a separator', () => {
    expect(isSamePath(String.raw`/a\b`, '/a/b', path.posix)).toBe(false)
    expect(isSamePath(String.raw`/a\b`, String.raw`/a\b`, path.posix)).toBe(true)
  })
})

describe('AC-used-atoms-52 - row 61: two directories are the same one', () => {
  it('a backslash is a character of the name on POSIX, not a separator', () => {
    expect(isSameDirectory(String.raw`/a\b`, '/a/b', path.posix)).toBe(false)
    expect(isSameDirectory(String.raw`/a\b`, String.raw`/a\b`, path.posix)).toBe(true)
  })
})
