#!/usr/bin/env node
import {main} from "./app.mjs";
await main(["demo",...process.argv.slice(2)]);
