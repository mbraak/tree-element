import * as fc from "fast-check";
import DocumentScrollParent from "treeElement/scrollHandler/documentScrollParent";
import { vi } from "vitest";

const SCROLL_INTERVAL = 40;

// Positions of the mouse on the page, for both pageX and pageY
const NEAR_EDGE = 10;
const AWAY_FROM_EDGE = 100;

const actionsArbitrary = fc.array(
  fc.oneof(
    fc.record({
      duration: fc.integer({ max: 100, min: 1 }),
      type: fc.constant("wait" as const),
    }),
    fc.record({
      type: fc.constantFrom(
        "moveAway" as const,
        "moveToEdge" as const,
        "stop" as const,
      ),
    }),
  ),
  { maxLength: 15 },
);

describe.each(["checkHorizontalScrolling", "checkVerticalScrolling"] as const)(
  "%s",
  (checkScrolling) => {
    type Action =
      | { duration: number; type: "wait" }
      | { type: "moveAway" }
      | { type: "moveToEdge" }
      | { type: "stop" };
    const scrollBy = vi.fn<() => void>();

    beforeEach(() => {
      vi.useFakeTimers();
      document.documentElement.scrollBy = scrollBy;
    });

    afterEach(() => {
      vi.useRealTimers();
      // Jsdom doesn't implement scrollBy, so there is no original to restore
      Reflect.deleteProperty(document.documentElement, "scrollBy");
    });

    const run = (scrollParent: DocumentScrollParent, action: Action) => {
      switch (action.type) {
        case "moveAway": {
          scrollParent[checkScrolling](AWAY_FROM_EDGE);
          break;
        }
        case "moveToEdge": {
          scrollParent[checkScrolling](NEAR_EDGE);
          break;
        }
        case "stop": {
          scrollParent.stopScrolling();
          break;
        }
        case "wait": {
          vi.advanceTimersByTime(action.duration);
          break;
        }
      }
    };

    const createScrollParent = (actions: Action[]) => {
      vi.clearAllTimers();

      const scrollParent = new DocumentScrollParent(
        document.createElement("div"),
        vi.fn<() => void>(),
      );

      for (const action of actions) {
        run(scrollParent, action);
      }

      scrollBy.mockClear();
      return scrollParent;
    };

    it("scrolls once per interval near the edge, whatever happened before", async () => {
      expect.hasAssertions();

      await fc.assert(
        fc.property(actionsArbitrary, (actions) => {
          const scrollParent = createScrollParent(actions);

          scrollParent[checkScrolling](NEAR_EDGE);
          vi.advanceTimersByTime(10 * SCROLL_INTERVAL);

          expect(scrollBy).toHaveBeenCalledTimes(10);
        }),
      );
    });

    it("has no pending timer after stopping or moving away", async () => {
      expect.hasAssertions();

      await fc.assert(
        fc.property(
          actionsArbitrary,
          fc.constantFrom<Action["type"]>("moveAway", "stop"),
          (actions, type) => {
            const scrollParent = createScrollParent(actions);

            run(scrollParent, { type } as Action);

            expect(vi.getTimerCount()).toBe(0);
          },
        ),
      );
    });
  },
);
