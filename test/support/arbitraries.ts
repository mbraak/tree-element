import type { NodeRecord } from "treeElement/node";

import * as fc from "fast-check";

// Tree data with unique ids 1..n. Each number picks the parent of a node from
// the root and the nodes before it.
export const treeDataArbitrary = (minLength = 0) =>
  fc.array(fc.nat(), { maxLength: 12, minLength }).map((parents) => {
    const root = { children: [] as NodeRecord[] };
    const records = [root];

    for (const [i, parent] of parents.entries()) {
      const record = { children: [], id: i + 1, name: `node${i + 1}` };
      records[parent % records.length]?.children.push(record);
      records.push(record);
    }

    return root.children;
  });
