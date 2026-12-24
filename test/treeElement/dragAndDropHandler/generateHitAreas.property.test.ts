import type { Position } from "treeElement/node";

import * as fc from "fast-check";
import { generateHitAreasFromPositions } from "treeElement/dragAndDropHandler/generateHitAreas";
import { Node } from "treeElement/node";

// A group has at most this many hit areas
const MAX_AREAS = 4;

const positionArbitrary = fc.constantFrom<Position>(
  "before",
  "after",
  "inside",
);

// Rows below each other, each with a height and the positions in the row. The
// heights can be fractional, like the ones from getBoundingClientRect.
const rowsArbitrary = (position: fc.Arbitrary<null | Position>) =>
  fc
    .record({
      heights: fc.array(
        fc.oneof(
          fc.integer({ max: 60, min: 1 }),
          fc.double({ max: 60, min: 1, noNaN: true }),
        ),
        { maxLength: 8, minLength: 8 },
      ),
      positions: fc.array(fc.array(position, { maxLength: 6, minLength: 1 }), {
        maxLength: 8,
        minLength: 1,
      }),
      top: fc.nat({ max: 1000 }),
    })
    .map(({ heights, positions, top }) => {
      let rowTop = top;

      return positions.map((rowPositions, i) => {
        const row = {
          bottom: rowTop + (heights[i] as number),
          positions: rowPositions,
          top: rowTop,
        };
        rowTop = row.bottom;

        return row;
      });
    });

type Rows =
  ReturnType<typeof rowsArbitrary> extends fc.Arbitrary<infer T> ? T : never;

const generateHitAreas = (rows: Rows) => {
  const node = new Node("node1");

  return generateHitAreasFromPositions(
    rows.flatMap(({ positions, top }) =>
      positions.map((position) => ({ node, position, top })),
    ),
    rows.at(-1)?.bottom ?? 0,
  );
};

describe("generateHitAreasFromPositions", () => {
  it("generates hit areas that are inside their row and don't overlap", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(
        rowsArbitrary(fc.option(positionArbitrary, { nil: null })),
        (rows) => {
          const hitAreas = generateHitAreas(rows);
          let previousBottom = rows[0]?.top ?? 0;
          let index = 0;

          for (const row of rows) {
            for (const position of row.positions.slice(0, MAX_AREAS)) {
              if (!position) {
                continue;
              }

              const area = hitAreas[index++];

              expect(area).toMatchObject({ position });
              expect(area?.top).toBeGreaterThanOrEqual(
                Math.max(previousBottom, row.top),
              );
              expect(area?.bottom).toBeGreaterThan(area?.top as number);
              expect(area?.bottom).toBeLessThanOrEqual(row.bottom);

              previousBottom = area?.bottom as number;
            }
          }

          expect(hitAreas).toHaveLength(index);
        },
      ),
    );
  });

  it("generates hit areas without gaps when all positions are allowed", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(rowsArbitrary(positionArbitrary), (rows) => {
        const hitAreas = generateHitAreas(rows);

        expect(hitAreas.map(({ top }) => top)).toStrictEqual([
          rows[0]?.top,
          ...hitAreas.slice(0, -1).map(({ bottom }) => bottom),
        ]);
        expect(hitAreas.at(-1)?.bottom).toBe(rows.at(-1)?.bottom);
      }),
    );
  });

  it("divides a row evenly", async () => {
    expect.hasAssertions();

    await fc.assert(
      fc.property(rowsArbitrary(positionArbitrary), (rows) => {
        const heights = generateHitAreas(rows).map(
          ({ bottom, top }) => bottom - top,
        );

        for (const { bottom, positions, top } of rows) {
          const count = Math.min(positions.length, MAX_AREAS);

          for (const height of heights.splice(0, count)) {
            expect(height).toBeCloseTo((bottom - top) / count);
          }
        }
      }),
    );
  });
});
