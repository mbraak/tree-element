import type TreeElement from "treeElement";

import terser from "@rollup/plugin-terser";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import {
  getTerserOptions,
  nodeMethodNames,
} from "../../config/terserOptions.mjs";

/*
The methods of a node share their names with the keys in the node data, and
`setData` ignores a key that is the name of a method. So the private methods of
`Node` have a fixed name in the minified bundle: a name that terser picks could
also be a key in somebody's data.

This minifies the debug bundle with the options of the production build, instead
of reading tree_element.js, which can be older than the source.
*/

const debugBundle = path.resolve(
  import.meta.dirname,
  "../../tree_element.debug.js",
);

const readDebugBundle = () => fs.readFileSync(debugBundle, "utf8");

const minify = async (code: string): Promise<string> => {
  type RenderChunk = (
    code: string,
    chunk: object,
    outputOptions: { format: string },
  ) => Promise<string>;

  const plugin = terser(getTerserOptions());
  const renderChunk = plugin.renderChunk as unknown as RenderChunk;

  return renderChunk(code, {}, { format: "iife" });
};

const runBundle = (code: string) =>
  vm.runInThisContext(`${code}\nTreeElement;`) as typeof TreeElement;

const getNodeMethodNames = (BundledTreeElement: typeof TreeElement) => {
  const treeElement = new BundledTreeElement({
    htmlElement: document.createElement("div"),
  });
  const prototype = Object.getPrototypeOf(treeElement.getTree()) as object;
  treeElement.deinit();

  return Object.getOwnPropertyNames(prototype);
};

describe("the minified bundle", () => {
  it("uses the fixed names for the private methods of Node", async () => {
    const code = readDebugBundle();
    const fixedNames = new Map(Object.entries(nodeMethodNames));
    const expectedNames = getNodeMethodNames(runBundle(code)).map(
      (name) => fixedNames.get(name) ?? name,
    );

    // Is a name different? Add it to nodeMethodNames in config/terserOptions.mjs
    expect(getNodeMethodNames(runBundle(await minify(code)))).toStrictEqual(
      expectedNames,
    );
  });

  it("keeps short keys in the node data", async () => {
    const MinifiedTreeElement = runBundle(await minify(readDebugBundle()));
    const lowercase = "a b c d e f g h i j k l m n o p q r s t u v w x y z";
    const letters = `${lowercase} ${lowercase.toUpperCase()}`.split(" ");
    const keys = letters.flatMap((first) => [
      first,
      `_${first}`,
      ...letters.map((second) => `${first}${second}`),
    ]);
    const data = {
      ...Object.fromEntries(keys.map((key) => [key, key])),
      _id: "_id",
      id: 1,
      name: "node1",
    };

    const treeElement = new MinifiedTreeElement({
      data: [data],
      htmlElement: document.createElement("div"),
    });
    const nodeData = treeElement.getTree().getData();
    treeElement.deinit();

    expect(nodeData).toMatchObject([data]);
  });
});
