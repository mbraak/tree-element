import type { ClassNames } from "../classNames";
import type { DropHint } from "../dragAndDropHandler/types";
import type { GetScrollLeft } from "../methodTypes";
import type { Node, Position } from "../node";

import BorderDropHint from "./borderDropHint";
import GhostDropHint from "./ghostDropHint";

// The options the node element reads: TreeElement passes its options object.
export interface NodeElementOptions {
  /* With multiSelect the focus moves independently of the selection, so
   * selecting doesn't change the tabindex or the focus.
   */
  multiSelect?: boolean;
  tabIndex?: number;
}

// What the node element calls on the scroll handler.
export interface NodeElementScroll {
  getScrollLeft: GetScrollLeft;
}

class NodeElement {
  public element: HTMLElement;
  public node: Node;
  protected classNames: ClassNames;
  private options: NodeElementOptions;
  private scroll: NodeElementScroll;

  constructor(
    node: Node,
    treeElement: HTMLElement,
    classNames: ClassNames,
    scroll: NodeElementScroll,
    options: NodeElementOptions,
  ) {
    this.classNames = classNames;
    this.node = node;
    this.options = options;
    this.scroll = scroll;

    // The root node has no element of its own; it uses the tree element.
    this.element = node.element ?? treeElement;
  }

  public addDropHint(position: Position): DropHint {
    return this.mustShowBorderDropHint(position)
      ? new BorderDropHint(
          this.element,
          this.scroll.getScrollLeft(),
          this.classNames,
        )
      : new GhostDropHint(this.node, this.element, position, this.classNames);
  }

  public deselect(): void {
    if (!this.isRendered()) {
      return;
    }

    this.element.classList.remove(this.classNames.selected);

    // Only a multiselect tree marks the nodes that are not selected
    if (this.options.multiSelect) {
      this.element.setAttribute("aria-selected", "false");
      return;
    }

    this.element.removeAttribute("aria-selected");

    // Check for null or undefined
    if (this.options.tabIndex != null) {
      this.element.setAttribute("tabindex", "-1");
    }

    this.element.blur();
  }

  public select(mustSetFocus: boolean): void {
    if (!this.isRendered()) {
      return;
    }

    this.element.classList.add(this.classNames.selected);
    this.element.setAttribute("aria-selected", "true");

    const tabIndex = this.options.tabIndex;

    // Check for null or undefined
    if (tabIndex != null && !this.options.multiSelect) {
      this.element.setAttribute("tabindex", String(tabIndex));
    }

    if (mustSetFocus) {
      this.element.focus();
    }
  }

  protected getUl(): HTMLUListElement | null {
    return this.element.querySelector(":scope > ul");
  }

  /* A node inside a closed folder is not rendered. Its selected and open
   * state is applied when it is rendered.
   */
  protected isRendered(): boolean {
    return Boolean(this.node.element);
  }

  protected mustShowBorderDropHint(position: Position): boolean {
    return position === "inside";
  }
}

export default NodeElement;
