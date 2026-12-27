import { existsSync } from "node:fs";
import process from "node:process";
import serve from "rollup-plugin-serve";

// Without this check, the server would use the tree_element.js in the project
// root, which has no coverage and can be older than the source.
if (!existsSync("coverage-build/tree_element.js")) {
  console.error(
    "coverage-build/tree_element.js is missing: run `pnpm build-with-coverage` first",
  );
  process.exit(1);
}

// Serves the test pages for Playwright. Creating the plugin starts the server.
// The bundle is built before the tests, so rollup doesn't run here: with
// rollup, the server already listens while tree_element.js is rewritten, so
// the first tests can load a partial file.
serve({
  contentBase: ["./coverage-build", "./devserver", "./"],
  port: 8080,
});
