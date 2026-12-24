import {readFileSync, readdirSync, writeFileSync} from "node:fs";
import {join} from "node:path";

export const rewrite = (folder, change) => {
  for (const entry of readdirSync(folder, {recursive: true, withFileTypes: true}).filter((found) => found.isFile())) {
    const path = join(entry.parentPath, entry.name);
    writeFileSync(path, change(readFileSync(path, "utf8")));
  }
};
