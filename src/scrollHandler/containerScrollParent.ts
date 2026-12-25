import type {
  HorizontalScrollDirection,
  VerticalScrollDirection,
} from "./scrollParent";

import { getElementPosition, getOffsetTop } from "../positionUtils";
import { ScrollParent } from "./scrollParent";

export default class ContainerScrollParent extends ScrollParent {
  protected getNewHorizontalScrollDirection(
    pageX: number,
  ): HorizontalScrollDirection | undefined {
    const scrollParentOffset = getElementPosition(this.container);
    const containerWidth = this.container.getBoundingClientRect().width;

    const rightEdge = scrollParentOffset.left + containerWidth;
    const leftEdge = scrollParentOffset.left;
    const isNearRightEdge = pageX > rightEdge - 20;

    if (isNearRightEdge) {
      return "right";
    }

    const isNearLeftEdge = pageX < leftEdge + 20;
    return isNearLeftEdge ? "left" : undefined;
  }

  protected getNewVerticalScrollDirection(
    pageY: number,
  ): undefined | VerticalScrollDirection {
    // Don't store the position: the container can move, for example when content
    // is added above it
    const top = getOffsetTop(this.container);

    if (pageY < top) {
      return "top";
    }

    const bottom = top + this.container.getBoundingClientRect().height;

    return pageY > bottom ? "bottom" : undefined;
  }
}
