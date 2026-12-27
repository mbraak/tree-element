import fs from "node:fs";
import path from "node:path";

// Every test adds a coverage file with a unique name, so remove the files of
// the previous run.
export default async function globalSetup() {
  await fs.promises.rm(path.join(process.cwd(), ".nyc_output"), {
    force: true,
    recursive: true,
  });
}
