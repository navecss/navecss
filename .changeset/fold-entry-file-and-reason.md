---
'@navecss/core': patch
---

Under `onUnknown: 'error'`, the one error that reports every problem in a stylesheet now says where each problem is, not only the first. When an earlier tool's source map puts the problems in more than one file, or does not map them all the same way, every later problem's line names its file (`file:line:column:`), so no line is read against the wrong file. A problem whose position is in the stylesheet as Nave received it is followed by a line that says so and why, as `onUnknown: 'warn'` already does for each warning. This applies in the Vite plugin and in the PostCSS plugin when it is given a previous source map. Under PostCSS with a previous source map, a later problem the map reaches is now printed at its mapped position, as it already was in Vite, instead of the processed one. A report whose problems all sit where the first one does prints as before.
