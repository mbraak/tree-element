# Changelog

All notable changes to tree-element are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/).

## Unreleased

### Changed

- `tree_element.css` is now minified. The readable version is
  `tree_element.debug.css`.

### Fixed

- Moving a node relative to itself with `moveNode` could remove it from the tree
  or change its position. Now it does nothing.
- Moving a node before or after the root node with `moveNode` removed it from the
  tree. Now it does nothing.
- The `removeChild` method of `Node` removed the last child when the given node
  was not a child. Now it does nothing.
- The `getPreviousNode` method of `Node` skipped nodes inside a closed folder
  that is the last child of the previous sibling. Now it returns the previous
  node regardless of whether it is visible, as documented.
- Drag and drop: the drop areas of a node could overlap the next node by one or
  two pixels, or leave a gap where dropping was not possible.
- Drag and drop: scrolling could become twice as fast, or more, when the mouse
  left the edge and quickly came back.
- Drag and drop: a tree in a scrollable container could scroll while the mouse was
  not near the edge, or not scroll near the edge, after the container had moved on
  the page.
- `deinit` didn't stop the scrolling when a node was being dragged near the edge.
- `setState` didn't close open folders that are not in `open_nodes`, so it didn't
  restore an earlier state. Now it closes them. Without `open_nodes`, the folders
  stay as they are.
- The tree could not be reached with the tab key when the selected node, or with
  `multiSelect` the last focused node, was in a closed folder. Now the first node
  is the tab stop then.
- Node data could overwrite the methods and internal properties of `Node`, for
  example with the key `hasChildren` or `__proto__`. This could break the whole
  tree. Now these keys are ignored.
- The names of private methods of `Node` in `tree_element.js` could be the same as a
  short key in the node data, for example `ci`. Now these names have an underscore
  and a digit, like `_1`.

## 0.4.2 - 2026-12-24

### Changed

- The bundle `tree_element.js` is 11% smaller: 33.8 kB instead of 38.2 kB, or
  11.0 kB instead of 12.7 kB with gzip.

### Removed

- The `refreshHitAreas` method. It's not part of the public API.
- The `initFromData` method of `Node`. It's not part of the public API.

### Fixed

- A node with id `0` was treated as a node without an id in some places:
  - Loading its children on demand didn't add `node=0` to the URL.
  - A saved state that selects it didn't add `selected_node=0` to the URL.
  - `saveState` and `getState` didn't save it as an open folder.
  - `updateNode` didn't update the id index when the id changed to `0`.
- Loading the children of a node without an id on demand added the
  `selected_node` parameter to the URL, as if the whole tree was loaded.

## 0.4.1 - 2026-11-14

### Added

- `multiSelect` can be turned on or off with `setOption`.
- Vertical lines from a folder to its children. Their color is the
  `--tree-element-line-color` custom property. Set it to `transparent` to hide
  them.
- The `--tree-element-toggler-size` custom property: the width of the
  toggler. The indentation and the tree lines follow it. It defaults to
  `max(24px, 1.5em)`, so the toggler and the indentation grow with a font
  larger than 16px.

### Changed

- `setOption` throws an error for an option that can only be set in the
  constructor. Before, the change was ignored or only partly applied. See
  [Changing an option later](https://mbraak.github.io/tree-element/reference/options#changing-an-option-later)
  for the options it accepts.
- The requests for `dataUrl` send an `Accept: application/json` header instead
  of `Content-Type: application/json`. The requests have no body, and without
  the `Content-Type` header a request to another origin no longer needs a
  preflight request.

### Fixed

- `openNode` on an empty folder also opens its closed parents.
- The focus stays on the focused node when the tree is rendered again, for
  example by `refresh`, `loadData`, `updateNode` or a drop. Before, the focus
  was lost and keyboard users had to find their place again.
- Changing `dragAndDrop` with `setOption` also updates the `tree-element-dnd`
  class, so tap dragging follows the new value.
- Changing `slide` with `setOption` also applies to folders that open while
  dragging over them.
- Changing `keyboardSupport` with `setOption` turns the keyboard handling on
  or off.
- Changing `tabIndex` with `setOption` also updates the nodes that are
  already rendered.
- When several nodes are selected and a click or `selectNode` selects just
  one node, `tree.deselect` is dispatched for the nodes that lose the
  selection. Before, they were deselected without an event, except for the
  one in the `deselectedNode` of `tree.select`.

## 0.4.0 - 2026-10-24

### Added

- The option `multiSelect` lets the user select multiple nodes.

### Changed

- Make the tree readable for screen readers.

## 0.3.2 - 2026-10-12

### Changed

- The default `closedIcon` and `openedIcon` triangles are larger and have the
  same width and height, like the triangle characters they replaced.

## 0.3.1 - 2026-10-11

### Fixed

- A relative `dataUrl`, such as `api/nodes.json`, is resolved against the page
  instead of the root of the site. This makes it work when the page is in a
  subdirectory, for example on GitHub Pages.
- The default `closedIcon` and `openedIcon` are now SVG triangles instead of
  text characters. This make sure they are the same on all platforms.

## 0.3.0 - 2026-10-11

### Added

- The keys `Home` and `End` select the first and the last visible node.
- The key `Enter` dispatches the new event `tree.activate`, for example to open
  the edit page of the node.
- The options `ariaLabel` and `ariaLabelledBy` give the tree an accessible name.
- The colors in `tree_element.css` are CSS custom properties, such as
  `--tree-element-title-color`, so you can change them or add a dark theme. See
  [Styling](https://mbraak.github.io/tree-element/guide/styling#colors).
- A folder's treeitem has `aria-busy="true"` while its children load.

### Fixed

- The tree can be reached with the tab key when no node is selected.
- Do not set `aria-label` for tree nodes. Rely on the node text instead.
- Screen readers no longer read the open/close toggler. It has
  `aria-hidden="true"`. `aria-expanded` on the node already has the state.
- When loading the children of a folder fails, the tree no longer requests them
  again and again. The folder stays closed. Opening it again retries.

### Changed

- The toggler and the rows are at least 24px high, and the toggler is at least
  24px wide: the Web Content Accessibility Guidelines 2.5.8 minimum for click
  targets. This makes the tree a bit taller. The toggler no longer has a
  margin. The space around its icon separates it from the title.
- The toggler is a `span` instead of an `a` without `href`. Update CSS that
  selects `a.tree-element-toggler`.
- When the user prefers reduced motion (`prefers-reduced-motion: reduce`),
  folders open and close without animation, unless `animationSpeed` is set.
- The method `selectNode` keeps an already selected node selected, as
  documented.
- The methods `closeNode` and `toggle` return a promise that is resolved when
  the folder is closed or opened, like `openNode`. Await it when you need to
  know the animation has finished.

## 0.2.0 - 2026-09-16

### Fixed

- The options `closedIcon` and `openedIcon` render a string as HTML instead of
  as text.

### Changed

- Make rendering faster by using templates.
- The children of a closed folder are rendered when the folder is opened,
  instead of when the tree is rendered. `onCreateLi` is called for a node when
  it is rendered.
- The method `getSelectedNode` returns null instead of false.
- The method `setState` saves the state to storage when `saveState` is enabled.

## 0.1.1 - 2026-09-06

### Changed

- `tree.load_failed` is also dispatched when a request fails with a network error.

## 0.1.0 - 2026-09-04

First release.

### Added

- Tree widget in plain JavaScript, with no runtime dependencies
- Load data from a JavaScript array or from a URL, with load on demand per node
- Drag and drop, with autoscroll and hooks to allow or veto a move
- Keyboard navigation
- Save the open and selected nodes to local storage
- Right-to-left support
- Typed events and options, with type declarations in the package
