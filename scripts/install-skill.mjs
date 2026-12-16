#!/usr/bin/env node
import {cli,closed} from "./guards.mjs";
export {closed as installSkill};
import {isMain} from "./entry.mjs";
if(isMain(import.meta.url)) await cli(closed);
