export type HorizontalScrollDirection = "left" | "right";
export type VerticalScrollDirection = "bottom" | "top";

export abstract class ScrollParent {
  protected container: HTMLElement;
  protected horizontalScrollDirection?: HorizontalScrollDirection;
  protected horizontalScrollTimeout?: number;

  protected refreshHitAreas: () => void;
  protected verticalScrollDirection?: VerticalScrollDirection;
  protected verticalScrollTimeout?: number;

  constructor(container: HTMLElement, refreshHitAreas: () => void) {
    this.container = container;
    this.refreshHitAreas = refreshHitAreas;
  }

  public checkHorizontalScrolling(pageX: number): void {
    const newHorizontalScrollDirection =
      this.getNewHorizontalScrollDirection(pageX);

    if (this.horizontalScrollDirection === newHorizontalScrollDirection) {
      return;
    }

    this.horizontalScrollDirection = newHorizontalScrollDirection;

    window.clearTimeout(this.horizontalScrollTimeout);

    if (newHorizontalScrollDirection) {
      this.startHorizontalScrollTimeout();
    }
  }

  public checkVerticalScrolling(pageY: number) {
    const newVerticalScrollDirection =
      this.getNewVerticalScrollDirection(pageY);

    if (this.verticalScrollDirection === newVerticalScrollDirection) {
      return;
    }

    this.verticalScrollDirection = newVerticalScrollDirection;

    window.clearTimeout(this.verticalScrollTimeout);

    if (newVerticalScrollDirection) {
      this.startVerticalScrollTimeout();
    }
  }

  public getScrollLeft(): number {
    return this.container.scrollLeft;
  }

  public scrollToY(top: number): void {
    this.container.scrollTop = top;
  }

  public stopScrolling() {
    this.horizontalScrollDirection = undefined;
    this.verticalScrollDirection = undefined;

    window.clearTimeout(this.horizontalScrollTimeout);
    window.clearTimeout(this.verticalScrollTimeout);
  }

  protected abstract getNewHorizontalScrollDirection(
    pageX: number,
  ): HorizontalScrollDirection | undefined;
  protected abstract getNewVerticalScrollDirection(
    pageY: number,
  ): undefined | VerticalScrollDirection;

  protected scrollHorizontally() {
    if (!this.horizontalScrollDirection) {
      return;
    }

    const distance = this.horizontalScrollDirection === "left" ? -20 : 20;
    this.container.scrollBy({
      behavior: "instant",
      left: distance,
      top: 0,
    });

    this.refreshHitAreas();

    this.startHorizontalScrollTimeout();
  }

  protected scrollVertically() {
    if (!this.verticalScrollDirection) {
      return;
    }

    const distance = this.verticalScrollDirection === "top" ? -20 : 20;
    this.container.scrollBy({
      behavior: "instant",
      left: 0,
      top: distance,
    });

    this.refreshHitAreas();

    this.startVerticalScrollTimeout();
  }

  // Always store the timeout, so it can be cleared. Otherwise scrolling can
  // start a second time while the old timeout is still pending.
  private startHorizontalScrollTimeout() {
    this.horizontalScrollTimeout = window.setTimeout(
      this.scrollHorizontally.bind(this),
      40,
    );
  }

  private startVerticalScrollTimeout() {
    this.verticalScrollTimeout = window.setTimeout(
      this.scrollVertically.bind(this),
      40,
    );
  }
}
