import type { NodeRecord, Position } from "treeElement/node";

import * as fc from "fast-check";
import { Node } from "treeElement/node";

import { treeDataArbitrary } from "../support/arbitraries";

type InsertMethod = "addAfter" | "addBefore" | "append" | "prepend";

// The numbers are arbitrary: pickNode turns them into a node of the current tree.
type Operation =
  | { childCount: number; method: InsertMethod; node: number; type: "insert" }
  | { node: number; position: Position; target: number; type: "move" }
  | { node: number; type: "addParent" }
  | { node: number; type: "remove" };

const positionArbitrary = fc.constantFrom<Position>(
  "before",
  "after",
  "inside",
);

const operationArbitrary: fc.Arbitrary<Operation> = fc.oneof(
  fc.record({
    childCount: fc.nat({ max: 2 }),
    method: fc.constantFrom<InsertMethod>(
      "addAfter",
      "addBefore",
      "append",
      "prepend",
    ),
    node: fc.nat(),
    type: fc.constant("insert" as const),
  }),
  fc.record({
    node: fc.nat(),
    position: positionArbitrary,
    target: fc.nat(),
    type: fc.constant("move" as const),
  }),
  fc.record({ node: fc.nat(), type: fc.constant("addParent" as const) }),
  fc.record({ node: fc.nat(), type: fc.constant("remove" as const) }),
);

const createTree = (data: NodeRecord[]) =>
  new Node(null, true).loadFromData(data);

// All nodes below this node, depth first. Throws if a node occurs twice, so a
// cycle doesn't lead to endless recursion.
const getNodes = (root: Node): Node[] => {
  const nodes = new Set<Node>();

  const visit = (parent: Node) => {
    for (const child of parent.children) {
      if (child === root || nodes.has(child)) {
        throw new Error(`Node ${child.name} occurs more than once`);
      }

      nodes.add(child);
      visit(child);
    }
  };

  visit(root);
  return [...nodes];
};

const pickNode = (nodes: Node[], index: number) =>
  nodes[index % nodes.length] as Node;

const without = (nodes: Node[], excluded: Node[]) =>
  nodes.filter((node) => !excluded.includes(node));

// Compares by identity: toStrictEqual would accept different nodes with equal data
const expectSameNodes = (actual: Node[], expected: Node[]) => {
  expect(actual.map((node) => node.name)).toStrictEqual(
    expected.map((node) => node.name),
  );
  expect(actual.every((node, i) => node === expected[i])).toBeTrue();
};

const getStructure = (tree: Node) =>
  getNodes(tree).map((node) => ({ id: node.id, parentId: node.parent?.id }));

const expectConsistentTree = (tree: Node) => {
  const nodes = getNodes(tree);

  for (const parent of [tree, ...nodes]) {
    for (const child of parent.children) {
      expect(child.parent).toBe(parent);
      expect(child.tree).toBe(tree);
    }
  }

  // The index has exactly the nodes in the tree
  expect(tree.idMapping?.size).toBe(nodes.length);

  for (const node of nodes) {
    expect(tree.getNodeById(node.id as number)).toBe(node);
  }
};

const expectMoved = (node: Node, target: Node, position: Position) => {
  switch (position) {
    case "after": {
      expect(target.getNextSibling()).toBe(node);

      break;
    }
    case "before": {
      expect(target.getPreviousSibling()).toBe(node);

      break;
    }
    case "inside": {
      expect(target.children[0]).toBe(node);

      break;
    }
  }
};

const expectInserted = (node: Node, target: Node, method: InsertMethod) => {
  switch (method) {
    case "addAfter": {
      expectMoved(node, target, "after");
      break;
    }
    case "addBefore": {
      expectMoved(node, target, "before");
      break;
    }
    case "append": {
      expect(target.children.at(-1)).toBe(node);

      break;
    }
    case "prepend": {
      expectMoved(node, target, "inside");
      break;
    }
  }
};

type CreateData = (childCount?: number) => NodeRecord;

// Returns a function that creates data for new nodes with unused ids.
const makeCreateData = (firstId: number): CreateData => {
  let nextId = firstId;

  const createData: CreateData = (childCount = 0) => {
    const id = nextId++;
    const children = Array.from({ length: childCount }, () => createData());

    return { children, id, name: `node${id}` };
  };

  return createData;
};

const runAddParent = (tree: Node, node: Node, createData: CreateData) => {
  const nodes = getNodes(tree);
  const originalParent = node.parent as Node;
  const siblings = originalParent.children;

  const newParent = node.addParent(createData()) as Node;

  expectSameNodes(originalParent.children, [newParent]);
  expectSameNodes(newParent.children, siblings);
  expectSameNodes(without(getNodes(tree), [newParent]), nodes);
};

const runInsert = (
  tree: Node,
  target: Node,
  method: InsertMethod,
  data: NodeRecord,
) => {
  const nodes = getNodes(tree);
  const newNode = target[method](data);

  if (!newNode) {
    // Only the root node can't have siblings
    expect(target).toBe(tree);
    expect(["addAfter", "addBefore"]).toContain(method);

    expectSameNodes(getNodes(tree), nodes);

    return;
  }

  expectInserted(newNode, target, method);

  expect(newNode.children.map((child) => child.id)).toStrictEqual(
    data.children?.map((child) => (child as NodeRecord).id),
  );

  expectSameNodes(
    without(getNodes(tree), [newNode, ...newNode.children]),
    nodes,
  );
};

const runMove = (tree: Node, node: Node, target: Node, position: Position) => {
  const nodes = getNodes(tree);
  const structure = getStructure(tree);
  const movedNodes = [node, ...getNodes(node)];
  // A node can't move into itself, and the root node can't have siblings
  const canMove =
    !movedNodes.includes(target) && (target !== tree || position === "inside");

  expect(tree.moveNode(node, target, position)).toBe(canMove);

  if (canMove) {
    expectMoved(node, target, position);

    expectSameNodes([node, ...getNodes(node)], movedNodes);
    expectSameNodes(
      without(getNodes(tree), movedNodes),
      without(nodes, movedNodes),
    );
  } else {
    expect(getStructure(tree)).toStrictEqual(structure);
  }
};

const runRemove = (tree: Node, node: Node) => {
  const nodes = getNodes(tree);
  const removedNodes = [node, ...getNodes(node)];

  node.remove();

  expect(node.parent).toBeNull();

  expectSameNodes(getNodes(tree), without(nodes, removedNodes));
};

// Runs an operation and checks its effect. The other nodes must always stay in
// the same order.
const runOperation = (
  tree: Node,
  operation: Operation,
  createData: CreateData,
) => {
  const nodes = getNodes(tree);
  const nodesWithRoot = [tree, ...nodes];

  if (operation.type === "insert") {
    const { childCount, method, node } = operation;
    runInsert(
      tree,
      pickNode(nodesWithRoot, node),
      method,
      createData(childCount),
    );
    return;
  }

  if (!nodes.length) {
    return;
  }

  const node = pickNode(nodes, operation.node);

  switch (operation.type) {
    case "addParent": {
      runAddParent(tree, node, createData);
      break;
    }
    case "move": {
      const target = pickNode(nodesWithRoot, operation.target);
      runMove(tree, node, target, operation.position);
      break;
    }
    case "remove": {
      runRemove(tree, node);
      break;
    }
  }
};

// Tree with random open and closed folders
const treeWithOpenStateArbitrary = fc
  .tuple(
    treeDataArbitrary(1),
    fc.array(fc.boolean(), { maxLength: 12, minLength: 12 }),
  )
  .map(([data, openStates]) => {
    const tree = createTree(data);

    for (const [i, node] of getNodes(tree).entries()) {
      node.is_open = openStates[i];
    }

    return tree;
  });

// Nodes that are not inside a closed folder, depth first
const getVisibleNodes = (tree: Node): Node[] =>
  getNodes(tree).filter((node) => {
    for (let parent = node.getParent(); parent; parent = parent.getParent()) {
      if (!parent.is_open) {
        return false;
      }
    }

    return true;
  });

const reversed = (nodes: Node[]) =>
  nodes.map((_, i) => nodes.at(-1 - i) as Node);

// Follows the steps from this node. Stops after maxCount nodes, so a cycle
// doesn't lead to an endless loop.
const walk = (
  start: Node | undefined,
  step: (node: Node) => Node | null,
  maxCount: number,
): Node[] => {
  const result: Node[] = [];
  let node = start ?? null;

  while (node && result.length < maxCount) {
    result.push(node);
    node = step(node);
  }

  return result;
};

describe("navigation", () => {
  it("visits all nodes in order with getNextNode", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(treeWithOpenStateArbitrary, (tree) => {
        const nodes = getNodes(tree);

        expectSameNodes(
          walk(nodes[0], (node) => node.getNextNode(), nodes.length + 1),
          nodes,
        );
      }),
    );
  });

  it("visits all nodes in reverse order with getPreviousNode", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(treeWithOpenStateArbitrary, (tree) => {
        const nodes = reversed(getNodes(tree));

        expectSameNodes(
          walk(nodes[0], (node) => node.getPreviousNode(), nodes.length + 1),
          nodes,
        );
      }),
    );
  });

  it("visits the visible nodes in order with getNextVisibleNode", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(treeWithOpenStateArbitrary, (tree) => {
        const nodes = getVisibleNodes(tree);

        expectSameNodes(
          walk(nodes[0], (node) => node.getNextVisibleNode(), nodes.length + 1),
          nodes,
        );
      }),
    );
  });

  it("visits the visible nodes in reverse order with getPreviousVisibleNode", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(treeWithOpenStateArbitrary, (tree) => {
        const nodes = reversed(getVisibleNodes(tree));

        expectSameNodes(
          walk(
            nodes[0],
            (node) => node.getPreviousVisibleNode(),
            nodes.length + 1,
          ),
          nodes,
        );
      }),
    );
  });
});

describe("random operations", () => {
  it("keeps the tree consistent", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        treeDataArbitrary(),
        fc.array(operationArbitrary, { maxLength: 20 }),
        (data, operations) => {
          const tree = createTree(data);
          expectConsistentTree(tree);

          const createData = makeCreateData(1000);

          for (const operation of operations) {
            runOperation(tree, operation, createData);
            expectConsistentTree(tree);
          }
        },
      ),
    );
  });
});

describe("moveNode", () => {
  it("doesn't change the tree when moving a node to itself", async () => {
    await fc.assert(
      fc.property(
        treeDataArbitrary(1),
        fc.nat(),
        positionArbitrary,
        (data, index, position) => {
          const tree = createTree(data);
          const structure = getStructure(tree);
          const node = pickNode(getNodes(tree), index);

          expect(tree.moveNode(node, node, position)).toBeFalse();
          expect(getStructure(tree)).toStrictEqual(structure);
        },
      ),
    );
  });

  it("doesn't change the tree when moving next to the root", async () => {
    await fc.assert(
      fc.property(
        treeDataArbitrary(1),
        fc.nat(),
        fc.constantFrom<Position>("before", "after"),
        (data, index, position) => {
          const tree = createTree(data);
          const structure = getStructure(tree);
          const node = pickNode(getNodes(tree), index);

          expect(tree.moveNode(node, tree, position)).toBeFalse();
          expect(getStructure(tree)).toStrictEqual(structure);
        },
      ),
    );
  });
});

describe("removeChild", () => {
  it("doesn't remove another node when it isn't a child", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        treeDataArbitrary(2),
        fc.nat(),
        fc.nat(),
        (data, parentIndex, index) => {
          const tree = createTree(data);
          const nodes = getNodes(tree);
          const parent = pickNode([tree, ...nodes], parentIndex);
          const node = pickNode(nodes, index);
          fc.pre(node !== parent && node.parent !== parent);

          const children = [...parent.children];
          parent.removeChild(node);
          expectSameNodes(parent.children, children);
        },
      ),
    );
  });
});

describe("setData", () => {
  it("never overwrites a method", async () => {
    expect.hasAssertions();

    const methodNames = Object.getOwnPropertyNames(Node.prototype);

    await fc.assert(
      fc.property(
        fc.dictionary(
          fc.oneof(
            fc.constantFrom(...methodNames, "__proto__", "toString"),
            fc.string(),
          ),
          fc.anything(),
        ),
        (data) => {
          const node = new Node(data);

          expect(Object.getPrototypeOf(node)).toBe(Node.prototype);

          for (const name of methodNames) {
            expect(node[name]).toBe(Node.prototype[name]);
          }
        },
      ),
    );
  });
});
