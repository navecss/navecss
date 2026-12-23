---
'@navecss/core': patch
---

The PostCSS plugin now names the right place for a problem in these cases, where it named a wrong one or failed.

- On Turbopack, a problem in a file another tool inlined, such as one `postcss-import` reads, is printed with that file's name instead of the entry file's. The entry file keeps the path Turbopack gives it.
- When an earlier tool's source map lists a problem's source as `null`, the message no longer points at a file named `null`. It names the CSS file as Nave received it, with the line and column there, followed by a line that says the source map names no file for it.
- When the source map points past the end of its own list of sources, the same is printed. Before, the whole message was replaced by `No element indexed by 1`.
- Both of those also hold for an order warning and for the error about an `extend` atom registered without declarations.
- A source the map names but PostCSS cannot turn into a path is named as the map writes it, at its mapped line and column. Before, the whole message was replaced by PostCSS's own error.
- Under `onUnknown: 'error'`, the report starts at the first problem in the stylesheet and lists the others in stylesheet order. Before, it sorted them by line number, even across files, so an imported file's problem on a low line could come first.
- The order warnings of one rule follow the stylesheet too.

A problem in a stylesheet read from one file, with no source map or with one that names every source, prints as before, unless a plugin added, moved or removed a directive.
