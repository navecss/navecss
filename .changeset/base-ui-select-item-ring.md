---
'@navecss/base-ui': minor
---

When a Select opens over its trigger and its popup holds only a `Select.List` and its scroll arrows, the
focus ring of every item now shows on all four sides. Until now the list cut off its left and right sides,
the top of the first item's ring and the bottom of the last one's.

To make room for the ring, the popup's padding is now on the `Select.List` while the popup is open over its
trigger. The popup and its items stay where they were, with one exception: a Select whose items, labels and
separators together are less than 100px tall, which is up to three items at the default sizes, can open
beside its trigger when the trigger is near the top or bottom of the window. There it used to open over the
trigger, cut short.

**Check these in your app, for a Select whose popup holds only the list and any scroll arrows:**

- **Your own padding on `Select.Popup`.** Over the trigger, Nave's padding on the list is now added to it.
  Set `padding: 0` on the popup and put your padding on the `Select.List`. Keep it at
  `max(6px, 0.375rem)` or more, or the ring can be cut off again:

  ```css
  @layer components.consumer {
    .my-popup {
      padding: 0;
    }
    .my-list {
      padding: 0.5rem;
    }
  }
  ```

- **Your own padding on `Select.List`.** Over the trigger it now replaces Nave's padding, where it used to be
  added to the popup's. Keep it at `max(6px, 0.375rem)` or more here too. That includes a `padding: 0`,
  set on the list or on every `ul` if you render the list as one: with it, the ring of every item is cut off.
- **A `Select.List` you render as a `ul`, with no padding of your own.** Nave's padding replaces the
  browser's, so over the trigger the items lose the browser's 40px indent. The popup gets narrower, its items
  get wider, or both, by 40px together, depending on the width of the trigger. With scroll arrows, also set
  `margin: 0` on the `ul`. The browser's own margins put the list out of line with the arrows, and the item
  the keyboard moves to can go partly under one, as before.
- **Negative margins you set on the `Select.List` to show the ring.** Remove them, or its sides are cut off
  again.
- **`clip-path: none` on the `Select.List`**, set to undo the cut under the up arrow. It now also undoes the
  one at the list's bottom edge, which hides what shows past the down arrow.
- **A long Select without scroll arrows.** Its items now scroll up to the popup's border, as they do in a
  popup beside its trigger, and so does a scrollbar that takes up space.

If the popup holds anything else, such as a header, or a `Select.List` inside another element, nothing
changes, and the list still cuts off the ring as before. Nothing changes in a popup that opens beside its
trigger either.

Components you copied from the registry stay as they are until you run `add` again. In a new copy, while
the popup is open over its trigger with only the list and any scroll arrows in it, a class of your own does
not change the padding of the popup or the list: change it in the copy's `.module.css`.
