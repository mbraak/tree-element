import type {
  CloseNode,
  FocusNode,
  GetActiveNode,
  GetFocusedNode,
  GetSelectedNode,
  GetTree,
  OpenNode,
  SelectNode,
  ToggleNodeInSelection,
  TriggerEvent,
} from "./methodTypes";
import type { Node } from "./node";
import type { TreeElementOptions } from "./options";

// The options the key handler reads: TreeElement passes its options object.
export type KeyHandlerOptions = Pick<
  TreeElementOptions,
  "keyboardSupport" | "multiSelect"
>;

// What the key handler calls on the selection: the SelectNodeHandler.
export interface KeyHandlerSelection {
  selectSingleNode: SelectNode;
  toggleNodeInSelection: ToggleNodeInSelection;
}

// What the key handler calls on the tree. TreeElement passes itself.
export interface KeyHandlerTree {
  closeNode: CloseNode;
  focusNode: FocusNode;
  getActiveNode: GetActiveNode;
  getFocusedNode: GetFocusedNode;
  getSelectedNode: GetSelectedNode;
  getTree: GetTree;
  openNode: OpenNode;
  triggerEvent: TriggerEvent;
}

/* The keys move from the selected node and select the node they move to.
 * With multiSelect they move from the focused node and only move the focus;
 * Space adds the focused node to the selection or removes it.
 */

export default class KeyHandler {
  // Whether the keydown listener is added. setKeyboardSupport changes it.
  private keyboardSupport: boolean;
  private options: KeyHandlerOptions;
  private selection: KeyHandlerSelection;
  private tree: KeyHandlerTree;

  constructor(
    tree: KeyHandlerTree,
    selection: KeyHandlerSelection,
    options: KeyHandlerOptions,
  ) {
    const keyboardSupport = options.keyboardSupport;

    this.tree = tree;
    this.selection = selection;
    this.keyboardSupport = keyboardSupport;
    this.options = options;

    if (keyboardSupport) {
      document.addEventListener("keydown", this.handleKeyDown);
    }
  }

  public deinit(): void {
    if (this.keyboardSupport) {
      document.removeEventListener("keydown", this.handleKeyDown);
    }
  }

  public moveDown(): boolean {
    return this.goToNode(this.getCurrentNode()?.getNextVisibleNode());
  }

  public moveUp(): boolean {
    return this.goToNode(this.getCurrentNode()?.getPreviousVisibleNode());
  }

  // Change keyboardSupport after construction
  public setKeyboardSupport(keyboardSupport: boolean): void {
    if (keyboardSupport === this.keyboardSupport) {
      return;
    }

    this.keyboardSupport = keyboardSupport;

    if (keyboardSupport) {
      document.addEventListener("keydown", this.handleKeyDown);
    } else {
      document.removeEventListener("keydown", this.handleKeyDown);
    }
  }

  // Activate the node, for example to open its edit page.
  private activate(node: Node, originalEvent: KeyboardEvent): boolean {
    this.tree.triggerEvent("tree.activate", { node, originalEvent });
    return true;
  }

  // No node is selected. These keys select the focused node, which is
  // usually the first node, see TreeElement.updateTabStop.
  private getCurrentNode(): Node | null {
    return this.options.multiSelect
      ? this.tree.getActiveNode()
      : this.tree.getSelectedNode();
  }

  // Move to the node: select it, or with multiSelect focus it.
  // Result: there was a node to move to.
  private goToNode(node?: Node | null): boolean {
    if (!node) {
      return false;
    }

    if (this.options.multiSelect) {
      this.tree.focusNode(node);
    } else {
      this.selection.selectSingleNode(node);
    }

    return true;
  }

  private handleArrowKey(key: string): boolean {
    switch (key) {
      case "ArrowDown": {
        return this.moveDown();
      }

      case "ArrowLeft": {
        return this.moveLeft();
      }

      case "ArrowRight": {
        return this.moveRight();
      }

      case "ArrowUp": {
        return this.moveUp();
      }

      default: {
        return false;
      }
    }
  }

  private handleKey(key: string, focusedNode: Node): boolean {
    return this.getCurrentNode()
      ? this.handleArrowKey(key)
      : this.handleKeyWithoutSelection(key, focusedNode);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const focusedNode = this.tree.getFocusedNode();

    if (!focusedNode) {
      return;
    }

    let isKeyHandled: boolean;

    switch (e.key) {
      case " ": {
        isKeyHandled = this.options.multiSelect
          ? this.toggle(focusedNode)
          : this.handleKey(e.key, focusedNode);
        break;
      }

      case "End": {
        isKeyHandled = this.goToNode(this.tree.getTree()?.getLastChild());
        break;
      }

      case "Enter": {
        // Without a selected node, activate the focused node
        isKeyHandled = this.activate(
          this.options.multiSelect
            ? focusedNode
            : (this.tree.getSelectedNode() ?? focusedNode),
          e,
        );
        break;
      }

      case "Home": {
        isKeyHandled = this.goToNode(this.tree.getTree()?.children[0]);
        break;
      }

      default: {
        isKeyHandled = this.handleKey(e.key, focusedNode);
      }
    }

    if (isKeyHandled) {
      e.preventDefault();
    }
  };

  private handleKeyWithoutSelection(key: string, focusedNode: Node): boolean {
    switch (key) {
      case " ":
      case "ArrowDown":
      case "ArrowRight": {
        return this.goToNode(focusedNode);
      }

      default: {
        return false;
      }
    }
  }

  private moveLeft(): boolean {
    const currentNode = this.getCurrentNode();

    /* istanbul ignore if */
    if (!currentNode) {
      return false;
    }

    if (currentNode.isFolder() && currentNode.is_open) {
      // Left on an open node closes the node
      void this.tree.closeNode(currentNode);
      return true;
    }
    // Left on a closed or end node moves focus to the node's parent
    return this.goToNode(currentNode.getParent());
  }

  private moveRight(): boolean {
    const currentNode = this.getCurrentNode();

    if (currentNode?.isFolder()) {
      // folder node
      if (currentNode.is_open) {
        // Right moves to the first child of an open node
        return this.goToNode(currentNode.getNextVisibleNode());
      }
      // Right expands a closed node
      void this.tree.openNode(currentNode);
      return true;
    }
    return false;
  }

  private toggle(node: Node): boolean {
    this.selection.toggleNodeInSelection(node);
    return true;
  }
}
