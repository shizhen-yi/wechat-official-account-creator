import {realpathSync} from "node:fs";
import {fileURLToPath} from "node:url";

export function isMain(url) {
  if (!process.argv[1]) return false;
  try { return realpathSync.native(process.argv[1])===fileURLToPath(url); }
  catch { return false; }
}
