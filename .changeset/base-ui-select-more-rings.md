---
'@navecss/base-ui': minor
---

In two more Selects, every item now has room for its focus ring on all four sides:

1. **Over its trigger, with a header or a footer beside the `Select.List`,** and no scroll arrows.
2. **Beside its trigger, with a `Select.List` you make scroll** and nothing else in the popup but its scroll arrows.

To make room for the ring, Nave's padding is now on the list there. In the first case the popup keeps its own padding too. These sizes change, with a 16px root font size:

- In the first case the popup gets wider, its items get narrower, or both, by 12px together, depending on the width of the trigger. The popup is also up to 12px taller, and the items are 6px further in than the header.
- In the second case the popup is 12px shorter, and its items stay where they were from side to side.

The ring can still be cut off in these cases. The README says what to do in each:

- a `Select.List` inside an element of your own, such as a `div`
- a `Select.List` you make scroll, in a popup beside its trigger that also holds something else, such as a header or a footer
- a header in a popup that has scroll arrows, where an arrow can also cover the item

**Check these if they are in your app:**

- **Your own padding on `Select.Popup`.** Nave's 6px on the list is now added to it in both cases, and in every popup beside its trigger that holds only a `Select.List` and its arrows. Set `padding: 0` on the popup and put your padding on the `Select.List`. A header or a footer then needs padding of its own.
- **Your own padding on `Select.List`.** In a popup beside its trigger that holds only a `Select.List` and its arrows, it now replaces Nave's padding, where it used to be added to the popup's. Keep it at `max(6px, 0.375rem)` or more, or the ring can be cut off. That includes a `padding: 0`, set on the list or on every `ul` if you render the list as one: with it, the ring of every item is cut off.
- **A `Select.List` you render as a `ul`, with no padding of your own.** Where Nave's padding is now on the list, it replaces the browser's, so the popup gets narrower, its items get wider, or both.
- **Negative margins you set on the `Select.List` to show the ring.** In a popup that holds only the list and its arrows, remove them, or its sides are cut off again.

Components you copied from the registry stay as they are until you run `add` again.
