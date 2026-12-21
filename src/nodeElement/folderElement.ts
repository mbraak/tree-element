import type { AnimationSpeed } from "../animation";
import type { ClassNames } from "../classNames";
import type { FolderIcons } from "../folderOpenState";
import type { TriggerEvent } from "../methodTypes";
import type { Node, Position } from "../node";
import type { NodeElementOptions, NodeElementScroll } from "./index";

import { slideDown, slideUp } from "../animation";
import { setFolderLiOpenState, setTogglerOpenState } from "../folderOpenState";
import NodeElement from "./index";

// What the folder element calls on the tree. TreeElement passes itself.
export interface FolderElementTree {
  renderChildren: RenderChildren;
  triggerEvent: TriggerEvent;
}

export type RenderChildren = (node: Node) => HTMLUListElement | null;

class FolderElement extends NodeElement {
  private icons: FolderIcons;
  private tree: FolderElementTree;

  constructor(
    node: Node,
    treeElement: HTMLElement,
    classNames: ClassNames,
    scroll: NodeElementScroll,
    options: NodeElementOptions,
    tree: FolderElementTree,
    icons: FolderIcons,
  ) {
    super(node, treeElement, classNames, scroll, options);

    this.icons = icons;
    this.tree = tree;
  }

  public async close(
    slide: boolean,
    animationSpeed: AnimationSpeed,
  ): Promise<void> {
    if (!this.node.is_open) {
      return;
    }

    this.node.is_open = false;

    if (this.isRendered()) {
      this.setButtonState(false);
      await this.setUlState(this.getUl(), false, slide, animationSpeed);
      this.setElementState(false);
    }

    this.tree.triggerEvent("tree.close", { node: this.node });
  }

  public async open(
    slide: boolean,
    animationSpeed: AnimationSpeed,
  ): Promise<void> {
    if (this.node.is_open) {
      return;
    }

    this.node.is_open = true;

    // A folder that is not rendered is rendered open when its parent is
    // opened
    if (this.isRendered()) {
      this.setButtonState(true);

      // The children are rendered the first time the folder is opened
      const ul = this.getUl() ?? this.tree.renderChildren(this.node);
      await this.setUlState(ul, true, slide, animationSpeed);

      this.setElementState(true);
    }

    this.tree.triggerEvent("tree.open", { node: this.node });
  }

  protected mustShowBorderDropHint(position: Position): boolean {
    return !this.node.is_open && position === "inside";
  }

  private getButton(): HTMLElement {
    return this.element.querySelector(
      `:scope > .${this.classNames.element} > .${this.classNames.toggler}`,
    ) as HTMLElement;
  }

  private setButtonState(isOpen: boolean): void {
    setTogglerOpenState(this.getButton(), isOpen, this.classNames, this.icons);
  }

  private setElementState(isOpen: boolean): void {
    setFolderLiOpenState(this.element, isOpen, this.classNames);
  }

  private async setUlState(
    ul: HTMLUListElement | null,
    isOpen: boolean,
    slide: boolean,
    animationSpeed: AnimationSpeed,
  ): Promise<void> {
    if (!ul) {
      return;
    }

    if (slide) {
      await (isOpen ? slideDown : slideUp)(ul, animationSpeed);
    } else {
      ul.style.display = isOpen ? "block" : "none";
    }
  }
}

export default FolderElement;
