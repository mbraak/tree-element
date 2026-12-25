import type { NodeData, NodeId, NodeRecord } from "treeElement/node";
import type { TreeElementOptions } from "treeElement/options";
import type { SavedState } from "treeElement/saveStateHandler";

import * as fc from "fast-check";
import TreeElement from "treeElement";
import { Node } from "treeElement/node";

import { treeDataArbitrary } from "../support/arbitraries";

// Data as it is after saving it as json. This removes undefined values.
const toJsonData = (data: unknown): unknown => {
  const json = JSON.stringify(data);
  return JSON.parse(json);
};

describe("getData and loadFromData", () => {
  // Node data in all supported forms: a string or an object, with a name or a
  // label, with or without an id, and with custom properties.
  const { nodes: nodesArbitrary } = fc.letrec<{
    node: NodeData;
    nodes: NodeData[];
  }>((tie) => ({
    node: fc.oneof(
      { depthSize: "small" },
      fc.string(),
      fc
        .tuple(
          fc.constantFrom("label", "name"),
          fc.string(),
          fc.record(
            {
              children: tie("nodes"),
              color: fc.jsonValue({ maxDepth: 2 }),
              id: fc.oneof(fc.integer(), fc.string()),
              is_open: fc.boolean(),
            },
            { requiredKeys: [] },
          ),
        )
        .map(([nameKey, name, properties]) => ({
          ...properties,
          [nameKey]: name,
        })),
    ),
    nodes: fc.array(tie("node"), { maxLength: 4 }),
  }));

  // The data that getData returns: always objects with a name, and no empty
  // children.
  const normalize = (data: NodeData[]): NodeRecord[] =>
    data.map((nodeData) => {
      if (typeof nodeData === "string") {
        return { name: nodeData };
      }

      const { children, label, name, ...properties } = nodeData;

      return {
        ...properties,
        name: name ?? label,
        ...(children?.length && { children: normalize(children) }),
      };
    });

  const load = (data: NodeData[]) => new Node(null, true).loadFromData(data);

  it("returns the loaded data", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(nodesArbitrary, (data) => {
        expect(toJsonData(load(data).getData())).toStrictEqual(
          toJsonData(normalize(data)),
        );
      }),
    );
  });

  it("returns the same data after loading it again", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(nodesArbitrary, (data) => {
        const savedData = toJsonData(load(data).getData()) as NodeData[];

        expect(toJsonData(load(savedData).getData())).toStrictEqual(savedData);
      }),
    );
  });
});

describe("state", () => {
  // The number is arbitrary: it is turned into a node of the tree
  interface Action {
    node: number;
    type: "close" | "deselect" | "open" | "select";
  }

  const actionsArbitrary = fc.array(
    fc.record({
      node: fc.nat(),
      type: fc.constantFrom<Action["type"]>(
        "close",
        "deselect",
        "open",
        "select",
      ),
    }),
    { maxLength: 15 },
  );

  // Runs the function with a new tree, and removes the tree afterwards
  const withTree = async (
    data: NodeRecord[],
    run: (tree: TreeElement) => Promise<void> | void,
    options: Partial<TreeElementOptions> = {},
  ) => {
    const htmlElement = document.createElement("div");
    document.body.append(htmlElement);

    const tree = new TreeElement({
      data,
      htmlElement,
      saveState: true,
      slide: false,
      ...options,
    });

    try {
      await run(tree);
    } finally {
      tree.deinit();
      htmlElement.remove();
    }
  };

  const runAction = async (
    tree: TreeElement,
    node: Node,
    type: Action["type"],
  ) => {
    switch (type) {
      case "close": {
        await tree.closeNode(node);
        break;
      }
      case "deselect": {
        tree.removeFromSelection(node);
        break;
      }
      case "open": {
        await tree.openNode(node);
        break;
      }
      case "select": {
        const parent = node.getParent();

        // addToSelection also opens the parents, but doesn't wait for it
        if (parent) {
          await tree.openNode(parent);
        }

        tree.addToSelection(node);
        break;
      }
    }
  };

  const runActions = async (tree: TreeElement, actions: Action[]) => {
    const nodes = tree.getTree().filter(() => true);

    for (const { node, type } of actions) {
      await runAction(tree, nodes[node % nodes.length] as Node, type);
    }
  };

  // The order of the ids has no meaning
  const getStateAsSets = (state: null | SavedState) => ({
    open_nodes: new Set<NodeId>(state?.open_nodes),
    selected_node: new Set<NodeId>(state?.selected_node),
  });

  // What the user sees. Nodes in a closed folder can be in the DOM, when the
  // folder was open before.
  const getVisibleState = () =>
    [...document.querySelectorAll("[role=treeitem]")]
      .filter(
        (element) => !element.parentElement?.closest("[aria-expanded=false]"),
      )
      .map((element) => ({
        expanded: element.getAttribute("aria-expanded"),
        name: element.querySelector(".tree-element-title")?.textContent,
        selected: element.getAttribute("aria-selected") === "true",
      }));

  beforeEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("restores the saved state in a new tree with the same data", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        treeDataArbitrary(1),
        actionsArbitrary,
        async (data, actions) => {
          localStorage.clear();

          let state: null | SavedState = null;
          let visibleState: unknown;

          await withTree(data, async (tree) => {
            await runActions(tree, actions);
            state = tree.getState();
            visibleState = getVisibleState();
          });

          await withTree(data, (tree) => {
            expect(getStateAsSets(tree.getState())).toStrictEqual(
              getStateAsSets(state),
            );
            expect(getVisibleState()).toStrictEqual(visibleState);
          });
        },
      ),
    );
  });

  it("always has a visible tab stop", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        treeDataArbitrary(1),
        actionsArbitrary,
        fc.boolean(),
        async (data, actions, multiSelect) => {
          localStorage.clear();

          await withTree(
            data,
            async (tree) => {
              const nodes = tree.getTree().filter(() => true);

              for (const { node, type } of actions) {
                await runAction(tree, nodes[node % nodes.length] as Node, type);

                const tabStops = [
                  ...document.querySelectorAll("[role=treeitem][tabindex='0']"),
                ].filter(
                  (element) =>
                    !element.parentElement?.closest("[aria-expanded=false]"),
                );

                // Without multiSelect, every selected node is a tab stop
                expect(tabStops.length).toBeGreaterThanOrEqual(1);
                expect(!multiSelect || tabStops.length === 1).toBeTrue();
              }
            },
            { multiSelect },
          );
        },
      ),
    );
  });

  it("restores an earlier state with setState", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        treeDataArbitrary(1),
        actionsArbitrary,
        actionsArbitrary,
        async (data, actions, laterActions) => {
          localStorage.clear();

          await withTree(data, async (tree) => {
            await runActions(tree, actions);
            const state = tree.getState() as SavedState;
            const visibleState = getVisibleState();

            await runActions(tree, laterActions);
            tree.setState(state);

            expect(getStateAsSets(tree.getState())).toStrictEqual(
              getStateAsSets(state),
            );
            expect(getVisibleState()).toStrictEqual(visibleState);
          });
        },
      ),
    );
  });
});
