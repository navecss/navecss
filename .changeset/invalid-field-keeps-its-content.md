---
'@navecss/base-ui': patch
---

A Combobox or Autocomplete field no longer moves its content when it turns invalid, and one that
holds chips no longer grows. The invalid border is thicker than the resting one, and `InputGroup` now
keeps room for the difference, as the Number Field already did.

Making that room moves a few things in a valid field too. With a 16px root:

- The buttons in an `InputGroup` sit 1px further in and are 36px tall where they were 38px. The
  field keeps its size.
- Text typed after chips starts 1px closer to them.
- A Number Field's text starts 1px closer to the border, in line with an Input's. A Number Field
  sized by its content is 2px narrower.
- A Combobox or Autocomplete `Input` outside an `InputGroup` has 1px less padding on its left and
  right, and `Chips` outside one 1px less on every side.

These lengths grow with the root font size, as the borders do. At a root of 10px or 12px, a field
with chips is 2px or 1px taller, because the room for a chip's focus ring has a minimum.

If you override `--nave-border-width-sm` or `--nave-border-width-mark`, give the value a unit, on
zero too. A bare `0` now removes the padding around the text and the chips in these fields. Write
`0px`.

If you copied one of these components into your project, copy it again to get the fix.
