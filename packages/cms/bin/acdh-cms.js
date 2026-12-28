#!/usr/bin/env node

/** Not built, so that it can be linked before the package is. */

import { run } from "../dist/cli.js";

process.exitCode = await run(process.argv.slice(2));
