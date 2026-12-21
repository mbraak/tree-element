import type { ClassNames } from "../classNames";
import type {
  GetScrollLeft,
  GetTree,
  OpenNode,
  RefreshElements,
  TriggerEvent,
} from "../methodTypes";
import type { PositionInfo } from "../mouseUtils";
import type { Node } from "../node";
import type NodeElement from "../nodeElement";
import type { TreeElementOptions } from "../options";
import type { DropHint, HitArea } from "./types";

import { getElementPosition } from "../positionUtils";
import binarySearch from "./binarySearch";
import DragElement from "./dragElement";
import generateHitAreas from "./generateHitAreas";

// The options the handler reads: TreeElement passes its options object.
export type DragAndDropHandlerOptions = Pick<
  TreeElementOptions,
  | "autoEscape"
  | "onCanMove"
  | "onCanMoveTo"
  | "onDragMove"
  | "onDragStop"
  | "onIsMoveHandle"
  | "openFolderDelay"
>;

// What the handler calls on the scroll handler.
export interface DragAndDropHandlerScroll {
  getScrollLeft: GetScrollLeft;
}

// What the handler calls on the tree. TreeElement passes itself.
export interface DragAndDropHandlerTree {
  getNodeElement: (element: HTMLElement) => NodeElement | null;
  getNodeElementForNode: (node: Node) => NodeElement;
  getTree: GetTree;
  openNode: OpenNode;
  refreshElements: RefreshElements;
  triggerEvent: TriggerEvent;
}

interface Dimensions {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

export class DragAndDropHandler {
  public currentItem: NodeElement | null;
  public hitAreas: HitArea[];
  public hoveredArea: HitArea | null;
  public isDragging: boolean;
  private classNames: ClassNames;
  private dragElement: DragElement | null;
  private openFolderTimer: null | number;
  private options: DragAndDropHandlerOptions;
  private previousGhost: DropHint | null;
  private scroll: DragAndDropHandlerScroll;
  private tree: DragAndDropHandlerTree;
  private treeElement: HTMLElement;

  constructor(
    tree: DragAndDropHandlerTree,
    scroll: DragAndDropHandlerScroll,
    treeElement: HTMLElement,
    classNames: ClassNames,
    options: DragAndDropHandlerOptions,
  ) {
    this.classNames = classNames;
    this.options = options;
    this.scroll = scroll;
    this.tree = tree;
    this.treeElement = treeElement;
    this.hoveredArea = null;
    this.hitAreas = [];
    this.isDragging = false;
    this.currentItem = null;

    this.dragElement = null;
    this.openFolderTimer = null;
    this.previousGhost = null;
  }

  public mouseCapture(positionInfo: PositionInfo): boolean | null {
    const element = positionInfo.target;

    if (!this.mustCaptureElement(element)) {
      return null;
    }

    if (this.options.onIsMoveHandle && !this.options.onIsMoveHandle(element)) {
      return null;
    }

    let nodeElement = this.tree.getNodeElement(element);

    if (
      nodeElement &&
      this.options.onCanMove &&
      !this.options.onCanMove(nodeElement.node)
    ) {
      nodeElement = null;
    }

    this.currentItem = nodeElement;
    return this.currentItem != null;
  }

  public mouseDrag(positionInfo: PositionInfo): boolean {
    if (!this.currentItem || !this.dragElement) {
      return false;
    }

    this.dragElement.move(positionInfo.pageX, positionInfo.pageY);

    const area = this.findHoveredArea(positionInfo.pageX, positionInfo.pageY);

    if (area && this.canMoveToArea(area, this.currentItem)) {
      if (this.hoveredArea !== area) {
        this.hoveredArea = area;

        // If this is a closed folder, start timer to open it
        if (this.mustOpenFolderTimer(area)) {
          this.startOpenFolderTimer(area.node);
        } else {
          this.stopOpenFolderTimer();
        }

        this.updateDropHint();
      }
    } else {
      this.removeDropHint();
      this.stopOpenFolderTimer();
      this.hoveredArea = area;
    }

    if (!area && this.options.onDragMove) {
      this.options.onDragMove(
        this.currentItem.node,
        positionInfo.originalEvent,
      );
    }

    return true;
  }

  public mouseStart(positionInfo: PositionInfo): boolean {
    if (!this.currentItem) {
      return false;
    }

    this.refresh();

    const { left, top } = getElementPosition(positionInfo.target);

    const node = this.currentItem.node;

    this.dragElement = new DragElement({
      autoEscape: this.options.autoEscape,
      classNames: this.classNames,
      nodeName: node.name,
      offsetX: positionInfo.pageX - left,
      offsetY: positionInfo.pageY - top,
      treeElement: this.treeElement,
    });

    this.isDragging = true;
    this.currentItem.element.classList.add(this.classNames.moving);

    return true;
  }

  public mouseStop(positionInfo: PositionInfo): void {
    this.moveItem(positionInfo);
    this.clear();
    this.removeHover();
    this.removeDropHint();
    this.removeHitAreas();

    const currentItem = this.currentItem;

    if (this.currentItem) {
      this.currentItem.element.classList.remove(this.classNames.moving);
      this.currentItem = null;
    }

    this.isDragging = false;

    if (!this.hoveredArea && currentItem && this.options.onDragStop) {
      this.options.onDragStop(currentItem.node, positionInfo.originalEvent);
    }
  }

  public refresh(): void {
    this.removeHitAreas();

    if (!this.currentItem) {
      return;
    }

    const currentNode = this.currentItem.node;
    this.generateHitAreas(currentNode);
    this.currentItem = this.tree.getNodeElementForNode(currentNode);

    if (this.isDragging) {
      this.currentItem.element.classList.add(this.classNames.moving);
    }
  }

  private canMoveToArea(area: HitArea, currentItem: NodeElement): boolean {
    return this.options.onCanMoveTo
      ? this.options.onCanMoveTo(currentItem.node, area.node, area.position)
      : true;
  }

  private clear(): void {
    if (!this.dragElement) {
      return;
    }

    this.dragElement.remove();
    this.dragElement = null;
  }

  private findHoveredArea(x: number, y: number): HitArea | null {
    const dimensions = this.getTreeDimensions();

    if (
      x < dimensions.left ||
      y < dimensions.top ||
      x > dimensions.right ||
      y > dimensions.bottom
    ) {
      return null;
    }

    return binarySearch<HitArea>(this.hitAreas, (area) => {
      if (y < area.top) {
        return 1;
      }
      return y > area.bottom ? -1 : 0;
    });
  }

  private generateHitAreas(currentNode: Node): void {
    const tree = this.tree.getTree();

    this.hitAreas = tree
      ? generateHitAreas(tree, currentNode, this.getTreeDimensions().bottom)
      : [];
  }

  private getTreeDimensions(): Dimensions {
    // Return the dimensions of the tree. Add a margin to the bottom to allow
    // to drag-and-drop after the last element.
    const treePosition = getElementPosition(this.treeElement);
    const left = treePosition.left + this.scroll.getScrollLeft();
    const top = treePosition.top;

    return {
      bottom: top + this.treeElement.clientHeight + 16,
      left,
      right: left + this.treeElement.clientWidth,
      top,
    };
  }

  /*
  Move the dragged node to the selected position in the tree.
  */
  private moveItem(positionInfo: PositionInfo): void {
    if (!(
      this.currentItem &&
      this.hoveredArea?.position &&
      this.canMoveToArea(this.hoveredArea, this.currentItem)
    )) {
      return;
    }

    const movedNode = this.currentItem.node;
    const targetNode = this.hoveredArea.node;
    const position = this.hoveredArea.position;
    const previousParent = movedNode.parent;

    if (position === "inside") {
      this.hoveredArea.node.is_open = true;
    }

    const doMove = (): void => {
      const tree = this.tree.getTree();

      if (!tree) {
        return;
      }

      tree.moveNode(movedNode, targetNode, position);

      this.treeElement.textContent = "";
      this.tree.refreshElements(null);
    };

    if (
      this.tree.triggerEvent("tree.move", {
        moveInfo: {
          doMove,
          movedNode,
          originalEvent: positionInfo.originalEvent,
          position,
          previousParent,
          targetNode,
        },
      })
    ) {
      doMove();
    }
  }

  private mustCaptureElement(element: HTMLElement): boolean {
    return !["INPUT", "SELECT", "TEXTAREA"].includes(element.nodeName);
  }

  private mustOpenFolderTimer(area: HitArea): boolean {
    const node = area.node;

    return node.isFolder() && !node.is_open && area.position === "inside";
  }

  private removeDropHint(): void {
    if (this.previousGhost) {
      this.previousGhost.remove();
    }
  }

  private removeHitAreas(): void {
    this.hitAreas = [];
  }

  private removeHover(): void {
    this.hoveredArea = null;
  }

  private startOpenFolderTimer(folder: Node): void {
    const openFolder = (): void => {
      void this.tree.openNode(folder).then(() => {
        this.refresh();
        this.updateDropHint();
      });
    };

    this.stopOpenFolderTimer();

    const openFolderDelay = this.options.openFolderDelay;

    if (openFolderDelay !== false) {
      this.openFolderTimer = window.setTimeout(openFolder, openFolderDelay);
    }
  }

  private stopOpenFolderTimer(): void {
    if (!this.openFolderTimer) {
      return;
    }

    clearTimeout(this.openFolderTimer);
    this.openFolderTimer = null;
  }

  private updateDropHint(): void {
    if (!this.hoveredArea) {
      return;
    }

    // remove previous drop hint
    this.removeDropHint();

    // add new drop hint
    const nodeElement = this.tree.getNodeElementForNode(this.hoveredArea.node);
    this.previousGhost = nodeElement.addDropHint(this.hoveredArea.position);
  }
}
