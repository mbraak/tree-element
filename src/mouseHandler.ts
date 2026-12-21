import type { ClassNames } from "./classNames";
import type { TriggerEvent } from "./methodTypes";
import type { PositionInfo } from "./mouseUtils";
import type { Node } from "./node";
import type { TreeElementOptions } from "./options";

import {
  getPositionInfoFromMouseEvent,
  getPositionInfoFromTouch,
} from "./mouseUtils";

export type GetMouseDelay = () => number;
export type GetNode = (element: HTMLElement) => Node | null;
export type MouseCapture = (positionInfo: PositionInfo) => boolean | null;
// The options the handler reads: TreeElement passes its options object.
export type MouseHandlerOptions = Pick<
  TreeElementOptions,
  "startDndDelay" | "useContextMenu"
>;

// What the handler calls on the tree. TreeElement passes itself.
export interface MouseHandlerTree {
  clickTitle: (node: Node) => void;
  getNode: GetNode;
  mouseCapture: MouseCapture;
  mouseDrag: (positionInfo: PositionInfo) => void;
  mouseStart: MouseStart;
  mouseStop: (positionInfo: PositionInfo) => void;
  toggle: (node: Node) => Promise<void>;
  triggerEvent: TriggerEvent;
}

export type MouseStart = (positionInfo: PositionInfo) => boolean;

interface ClickTarget {
  node: Node;
  type: "button" | "label";
}

class MouseHandler {
  private classNames: ClassNames;
  private element: HTMLElement;

  private isMouseDelayMet: boolean;

  private isMouseStarted: boolean;

  private mouseDelayTimer: null | number;

  private mouseDownInfo: null | PositionInfo;
  private options: MouseHandlerOptions;
  private tree: MouseHandlerTree;
  // As it was when the listeners were added, so that deinit removes them.
  private useContextMenu: boolean;

  constructor(
    tree: MouseHandlerTree,
    element: HTMLElement,
    classNames: ClassNames,
    options: MouseHandlerOptions,
  ) {
    const useContextMenu = options.useContextMenu;

    this.classNames = classNames;
    this.element = element;
    this.options = options;
    this.tree = tree;
    this.useContextMenu = useContextMenu;

    element.addEventListener("click", this.handleClick);
    element.addEventListener("dblclick", this.handleDblclick);
    element.addEventListener("mousedown", this.mouseDown, {
      passive: false,
    });
    element.addEventListener("touchstart", this.touchStart, {
      passive: false,
    });

    if (useContextMenu) {
      element.addEventListener("contextmenu", this.handleContextmenu);
    }

    this.isMouseStarted = false;
    this.mouseDelayTimer = null;
    this.isMouseDelayMet = false;
    this.mouseDownInfo = null;
  }
  public deinit(): void {
    this.element.removeEventListener("click", this.handleClick);
    this.element.removeEventListener("dblclick", this.handleDblclick);

    if (this.useContextMenu) {
      this.element.removeEventListener("contextmenu", this.handleContextmenu);
    }

    this.element.removeEventListener("mousedown", this.mouseDown);
    this.element.removeEventListener("touchstart", this.touchStart);
    this.removeMouseMoveEventListeners();
  }
  private getClickTarget(element: HTMLElement): ClickTarget | null {
    const button = element.closest<HTMLElement>(`.${this.classNames.toggler}`);

    if (button) {
      const node = this.tree.getNode(button);

      if (node) {
        return {
          node,
          type: "button",
        };
      }
    } else {
      const treeElement = element.closest<HTMLElement>(
        `.${this.classNames.element}`,
      );

      if (treeElement) {
        const node = this.tree.getNode(treeElement);
        if (node) {
          return {
            node,
            type: "label",
          };
        }
      }
    }

    return null;
  }
  private handleClick = (e: MouseEvent): void => {
    if (!e.target) {
      return;
    }

    const clickTarget = this.getClickTarget(e.target as HTMLElement);

    if (!clickTarget) {
      return;
    }

    switch (clickTarget.type) {
      case "button": {
        void this.tree.toggle(clickTarget.node);

        e.preventDefault();
        e.stopPropagation();
        break;
      }

      case "label": {
        if (
          this.tree.triggerEvent("tree.click", {
            node: clickTarget.node,
            originalEvent: e,
          })
        ) {
          this.tree.clickTitle(clickTarget.node);
        }
        break;
      }
    }
  };

  private handleContextmenu = (e: MouseEvent): void => {
    if (!e.target) {
      return;
    }

    const div = (e.target as HTMLElement).closest<HTMLElement>(
      `ul.${this.classNames.tree} .${this.classNames.element}`,
    );

    if (!div) {
      return;
    }

    const node = this.tree.getNode(div);

    if (!node) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    this.tree.triggerEvent("tree.contextmenu", {
      node,
      originalEvent: e,
    });
  };

  private handleDblclick = (e: MouseEvent): void => {
    if (!e.target) {
      return;
    }

    const clickTarget = this.getClickTarget(e.target as HTMLElement);

    if (clickTarget?.type === "label") {
      this.tree.triggerEvent("tree.dblclick", {
        node: clickTarget.node,
        originalEvent: e,
      });
    }
  };

  private handleMouseDown(positionInfo: PositionInfo): boolean {
    // We may have missed mouseup (out of window)
    if (this.isMouseStarted) {
      this.handleMouseUp(positionInfo);
    }

    this.mouseDownInfo = positionInfo;

    if (!this.tree.mouseCapture(positionInfo)) {
      return false;
    }

    this.handleStartMouse();

    return true;
  }

  private handleMouseMove(
    e: MouseEvent | TouchEvent,
    positionInfo: PositionInfo,
  ): void {
    if (this.isMouseStarted) {
      this.tree.mouseDrag(positionInfo);

      if (e.cancelable) {
        e.preventDefault();
      }
      return;
    }

    if (!this.isMouseDelayMet) {
      return;
    }

    if (this.mouseDownInfo) {
      this.isMouseStarted = this.tree.mouseStart(this.mouseDownInfo);
    }

    if (this.isMouseStarted) {
      this.tree.mouseDrag(positionInfo);

      if (e.cancelable) {
        e.preventDefault();
      }
    } else {
      this.handleMouseUp(positionInfo);
    }
  }
  private handleMouseUp(positionInfo: PositionInfo): void {
    this.removeMouseMoveEventListeners();
    this.isMouseDelayMet = false;
    this.mouseDownInfo = null;

    if (!this.isMouseStarted) {
      return;
    }

    this.isMouseStarted = false;
    this.tree.mouseStop(positionInfo);
  }

  private handleStartMouse(): void {
    document.addEventListener("mousemove", this.mouseMove, {
      passive: false,
    });
    document.addEventListener("touchmove", this.touchMove, {
      passive: false,
    });
    document.addEventListener("mouseup", this.mouseUp, { passive: false });
    document.addEventListener("touchend", this.touchEnd, {
      passive: false,
    });

    const mouseDelay = this.options.startDndDelay ?? 0;

    if (mouseDelay) {
      this.startMouseDelayTimer(mouseDelay);
    } else {
      this.isMouseDelayMet = true;
    }
  }

  private mouseDown = (e: MouseEvent): void => {
    // Left mouse button?
    if (e.button !== 0) {
      return;
    }

    const result = this.handleMouseDown(getPositionInfoFromMouseEvent(e));

    if (result && e.cancelable) {
      e.preventDefault();
    }
  };

  private mouseMove = (e: MouseEvent): void => {
    this.handleMouseMove(e, getPositionInfoFromMouseEvent(e));
  };

  private mouseUp = (e: MouseEvent): void => {
    this.handleMouseUp(getPositionInfoFromMouseEvent(e));
  };

  private removeMouseMoveEventListeners() {
    document.removeEventListener("mousemove", this.mouseMove);
    document.removeEventListener("touchmove", this.touchMove);
    document.removeEventListener("mouseup", this.mouseUp);
    document.removeEventListener("touchend", this.touchEnd);
  }

  private startMouseDelayTimer(mouseDelay: number): void {
    if (this.mouseDelayTimer) {
      clearTimeout(this.mouseDelayTimer);
    }

    this.mouseDelayTimer = window.setTimeout(() => {
      if (this.mouseDownInfo) {
        this.isMouseDelayMet = true;
      }
    }, mouseDelay);

    this.isMouseDelayMet = false;
  }

  private touchEnd = (e: TouchEvent): void => {
    if (e.touches.length > 1) {
      return;
    }

    const touch = e.touches[0];

    if (!touch) {
      return;
    }

    this.handleMouseUp(getPositionInfoFromTouch(touch, e));
  };

  private touchMove = (e: TouchEvent): void => {
    if (e.touches.length > 1) {
      return;
    }

    const touch = e.touches[0];

    if (!touch) {
      return;
    }

    this.handleMouseMove(e, getPositionInfoFromTouch(touch, e));
  };

  private touchStart = (e: TouchEvent): void => {
    if (e.touches.length > 1) {
      return;
    }

    const touch = e.touches[0];

    if (!touch) {
      return;
    }

    this.handleMouseDown(getPositionInfoFromTouch(touch, e));
  };
}

export default MouseHandler;
