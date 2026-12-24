import type {
  AddToSelection,
  GetNodeById,
  GetSelectedNodes,
  GetTree,
  OpenNode,
  RefreshElements,
  RemoveFromSelection,
} from "./methodTypes";
import type { Node, NodeId } from "./node";
import type { TreeElementOptions } from "./options";

import { isInt } from "./util";

export interface SavedState {
  open_nodes?: NodeId[];
  selected_node?: NodeId[];
}

// The options the handler reads: TreeElement passes its options object.
export type SaveStateHandlerOptions = Pick<
  TreeElementOptions,
  "onGetStateFromStorage" | "onSetStateFromStorage" | "saveState"
>;

// What the handler calls on the selection: the SelectNodeHandler.
export interface SaveStateHandlerSelection {
  addToSelection: AddToSelection;
  getSelectedNodes: GetSelectedNodes;
  removeFromSelection: RemoveFromSelection;
}

// What the handler calls on the tree. TreeElement passes itself.
export interface SaveStateHandlerTree {
  getNodeById: GetNodeById;
  getTree: GetTree;
  openNode: OpenNode;
  refreshElements: RefreshElements;
}

export default class SaveStateHandler {
  private options: SaveStateHandlerOptions;
  private selection: SaveStateHandlerSelection;
  private tree: SaveStateHandlerTree;

  constructor(
    tree: SaveStateHandlerTree,
    selection: SaveStateHandlerSelection,
    options: SaveStateHandlerOptions,
  ) {
    this.tree = tree;
    this.selection = selection;
    this.options = options;
  }

  public getNodeIdToBeSelected(): NodeId | null {
    // Without the saveState option there is no state
    const state = this.getStateFromStorage();

    return state?.selected_node ? (state.selected_node[0] ?? null) : null;
  }

  public getState(): SavedState {
    const getOpenNodeIds = (): NodeId[] => {
      const openNodes: NodeId[] = [];

      this.tree.getTree()?.iterate((node: Node) => {
        if (node.is_open && node.id != null && node.hasChildren()) {
          openNodes.push(node.id);
        }
        return true;
      });

      return openNodes;
    };

    const getSelectedNodeIds = (): NodeId[] => {
      const selectedNodeIds: NodeId[] = [];

      for (const node of this.selection.getSelectedNodes()) {
        if (node.id != null) {
          selectedNodeIds.push(node.id);
        }
      }

      return selectedNodeIds;
    };

    return {
      open_nodes: getOpenNodeIds(),
      selected_node: getSelectedNodeIds(),
    };
  }

  public getStateFromStorage(): null | SavedState {
    if (!this.options.saveState) {
      return null;
    }

    const jsonData = this.loadFromStorage();

    return jsonData ? this.parseState(jsonData) : null;
  }

  public saveState(): void {
    if (!this.options.saveState) {
      return;
    }

    const state = JSON.stringify(this.getState());

    if (this.options.onSetStateFromStorage) {
      this.options.onSetStateFromStorage(state);
    } else {
      localStorage.setItem(this.getKeyName(), state);
    }
  }

  /*
    Set initial state
    Don't handle nodes that are loaded on demand

    result: must load on demand (boolean)
    */
  public setInitialState(state: SavedState): boolean {
    const mustLoadOnDemand = state.open_nodes
      ? this.openInitialNodes(state.open_nodes)
      : false;

    this.resetSelection();

    if (state.selected_node) {
      this.selectInitialNodes(state.selected_node);
    }

    return mustLoadOnDemand;
  }

  public async setInitialStateOnDemand(state: SavedState): Promise<void> {
    let nodeIds = state.open_nodes;

    const openNodes = async () => {
      if (!nodeIds) {
        return;
      }

      const newNodesIds = [];

      for (const nodeId of nodeIds) {
        const node = this.tree.getNodeById(nodeId);

        if (node) {
          if (!node.is_loading) {
            if (node.load_on_demand) {
              await loadAndOpenNode(node);
            } else {
              await this.tree.openNode(node, false);
            }
          }
        } else {
          newNodesIds.push(nodeId);
        }
      }

      nodeIds = newNodesIds;

      if (state.selected_node && this.selectInitialNodes(state.selected_node)) {
        this.tree.refreshElements(null);
      }
    };

    const loadAndOpenNode = async (node: Node) => {
      await this.tree.openNode(node, false);
      await openNodes();
    };

    await openNodes();
  }

  // Set the state of a tree that can already have open folders
  public setState(state: SavedState): void {
    if (state.open_nodes) {
      this.closeOtherNodes(state.open_nodes);
    }

    this.setInitialState(state);
  }

  // Close the folders that are not in nodeIds. The state can't contain folders
  // without an id, so leave those as they are.
  private closeOtherNodes(nodeIds: NodeId[]): void {
    const openNodeIds = new Set(nodeIds);

    this.tree.getTree()?.iterate((node: Node) => {
      if (node.is_open && node.id != null && !openNodeIds.has(node.id)) {
        node.is_open = false;
      }
      return true;
    });
  }

  private getKeyName(): string {
    return typeof this.options.saveState === "string"
      ? this.options.saveState
      : "tree";
  }

  private loadFromStorage(): null | string {
    return this.options.onGetStateFromStorage
      ? this.options.onGetStateFromStorage()
      : localStorage.getItem(this.getKeyName());
  }

  private openInitialNodes(nodeIds: NodeId[]): boolean {
    let mustLoadOnDemand = false;

    for (const nodeId of nodeIds) {
      const node = this.tree.getNodeById(nodeId);

      if (node) {
        if (node.load_on_demand) {
          mustLoadOnDemand = true;
        } else {
          node.is_open = true;
        }
      }
    }

    return mustLoadOnDemand;
  }

  private parseState(jsonData: string): SavedState {
    const state = JSON.parse(jsonData) as Record<string, unknown>;

    // Check if selected_node is an int (instead of an array)
    if (state.selected_node && isInt(state.selected_node)) {
      // Convert to array
      state.selected_node = [state.selected_node];
    }

    return state;
  }

  private resetSelection(): void {
    const selectedNodes = this.selection.getSelectedNodes();

    for (const node of selectedNodes) {
      this.selection.removeFromSelection(node);
    }
  }

  // result: is a node selected?
  private selectInitialNodes(nodeIds: NodeId[]): boolean {
    let isNodeSelected = false;

    for (const nodeId of nodeIds) {
      const node = this.tree.getNodeById(nodeId);

      if (!node) {
        continue;
      }

      this.selection.addToSelection(node);
      isNodeSelected = true;
    }

    return isNodeSelected;
  }
}
