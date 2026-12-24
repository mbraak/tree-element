import type { PositionInfo } from "./mouseUtils";
import type { ScrollParent } from "./scrollHandler/scrollParent";

import createScrollParent from "./scrollHandler/createScrollParent";

export default class ScrollHandler {
  private refreshHitAreas: () => void;
  private scrollParent?: ScrollParent;
  private treeElement: HTMLElement;

  constructor(treeElement: HTMLElement, refreshHitAreas: () => void) {
    this.refreshHitAreas = refreshHitAreas;
    this.scrollParent = undefined;
    this.treeElement = treeElement;
  }

  public checkScrolling(positionInfo: PositionInfo): void {
    const scrollParent = this.getScrollParent();

    scrollParent.checkVerticalScrolling(positionInfo.pageY);
    scrollParent.checkHorizontalScrolling(positionInfo.pageX);
  }

  public getScrollLeft(): number {
    return this.getScrollParent().getScrollLeft();
  }

  public scrollToY(top: number): void {
    this.getScrollParent().scrollToY(top);
  }

  public stopScrolling() {
    // Without a scroll parent, nothing is scrolling
    this.scrollParent?.stopScrolling();
  }

  private getScrollParent(): ScrollParent {
    this.scrollParent ??= createScrollParent(
      this.treeElement,
      this.refreshHitAreas,
    );

    return this.scrollParent;
  }
}
