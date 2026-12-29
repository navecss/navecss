---
'@navecss/base-ui': minor
---

A Combobox or Autocomplete field no longer moves its content when it turns invalid, and one that
holds chips no longer grows. The invalid border is thicker than the resting one, and `InputGroup` now
keeps room for the difference, as the Number Field already did.

Making that room moves a few things in a valid field too. With a 16px root:

- The trigger and the clear button in an `InputGroup` sit 1px further in and are 2px shorter: in a
  field one row high, 36px where they were 38px. The field keeps its height, unless a chip or the
  input had only just wrapped and now fits: it can then be shorter. A field that holds chips and is
  sized by its content is 2px narrower.
- Text typed after chips starts 1px closer to them.
- A Number Field's text starts 1px closer to the border, in line with an Input's. A Number Field
  sized by its content is 2px narrower.
- A Combobox or Autocomplete `Input` outside an `InputGroup` has 1px less padding on its left and
  right, and `Chips` outside one 1px less on every side.

These lengths grow with the root font size, as the borders do. At a root of 13px or less, a valid
field with chips that wraps as before is taller, by at most 2px, because the room for a chip's focus
ring has a minimum. A chip that only just fitted can now wrap there, which can make the field taller
still.

If you override `--nave-border-width-sm` or `--nave-border-width-mark`, give the value a unit, on
zero too. A bare `0` now removes the padding around the text and the chips in these fields. Write
`0px`.

If you copied one of these components into your project, copy it again to get the fix.
