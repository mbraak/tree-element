import { babel } from "@rollup/plugin-babel";
import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import serve from "rollup-plugin-serve";
import tsConfigPaths from "rollup-plugin-tsconfig-paths";

import { getBanner } from "./banner.mjs";
import { getTerserOptions } from "./terserOptions.mjs";

const debugBuild = Boolean(process.env.DEBUG_BUILD);
const devServer = Boolean(process.env.SERVE);
const includeCoverage = Boolean(process.env.COVERAGE);

// The coverage build has its own directory, so it doesn't overwrite the bundle
// that is checked in.
const coverageDirectory = "coverage-build";

const getOutputFile = () => {
  if (debugBuild) {
    return "tree_element.debug.js";
  }

  return includeCoverage
    ? `${coverageDirectory}/tree_element.js`
    : "tree_element.js";
};

const resolvePlugin = resolve({ extensions: [".ts"] });

const babelConfigFile = includeCoverage
  ? "babel.coverage.config.json"
  : "babel.config.json";

const babelPlugin = babel({
  babelHelpers: "bundled",
  configFile: `./config/${babelConfigFile}`,
  extensions: [".ts"],
});

const plugins = [tsConfigPaths(), resolvePlugin, babelPlugin];

if (!debugBuild) {
  plugins.push(terser(getTerserOptions()));
}

if (devServer) {
  const servePlugin = serve({
    // The first directory that has the file is used
    contentBase: [
      ...(includeCoverage ? [`./${coverageDirectory}`] : []),
      "./devserver",
      "./",
    ],
    port: 8080,
  });
  plugins.push(servePlugin);
}

export default {
  input: "src/index.ts",
  output: {
    banner: getBanner(),
    file: getOutputFile(),
    format: "iife",
    name: "TreeElement",
    sourcemap: true,
  },
  plugins,
};
