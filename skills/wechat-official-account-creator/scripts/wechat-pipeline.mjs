#!/usr/bin/env node
// Compatibility surface only. No live provider is distributed.
import {isMain} from "../../../scripts/entry.mjs";
import {main,execute} from "../../../scripts/app.mjs";
import {closed,parse} from "../../../scripts/guards.mjs";
export {execute, parse as parseArgs};
export {parseFrontmatter} from "../../../scripts/markdown.mjs";
export {closed as createWechatApi, closed as resolveConfig, closed as prepareManifest, closed as buildConfirmationToken};
export const isValidPreviewRender=()=>false;
if (isMain(import.meta.url))
  await main(process.argv.slice(2));
