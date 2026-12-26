// The names of the private methods of `Node` in the minified bundle. The methods
// of a node share their names with the keys in the node data, so these names have
// an underscore and a digit: a name that terser picks, like `ci`, could also be a
// key in somebody's data.
//
// Add new private or hidden methods of `Node` here; mangledNames.test.ts fails if
// one is missing.
export const nodeMethodNames = {
  _addNodeToIndex: "_0",
  _addSibling: "_1",
  _createNode: "_2",
  _doRemoveChild: "_3",
  _getNodeClass: "_4",
  _loadChildrenFromData: "_5",
  _removeNodeFromIndex: "_6",
  _setParent: "_7",
};

// Terser uses the names in the name cache, and picks a name for the other
// properties. In the cache, the original names start with a `$`.
//
// This creates new options for every call, because the terser plugin adds the
// names that terser picked to the name cache.
export const getTerserOptions = () => ({
  compress: {
    passes: 3,
    // The code has no getters, so property reads can be treated as
    // side-effect free.
    pure_getters: true,
  },
  mangle: {
    properties: {
      regex: /^_/,
    },
  },
  nameCache: {
    props: {
      props: Object.fromEntries(
        Object.entries(nodeMethodNames).map(([name, mangledName]) => [
          `$${name}`,
          mangledName,
        ]),
      ),
    },
  },
  output: {
    comments: /@license/,
  },
});
