import { type EventHandler, defineEventHandler } from "nuxt/server";
import { cms } from "virtual:acdh-cms/server";

import { guard } from "../guard.ts";

const middleware: EventHandler = defineEventHandler((event) => guard(cms, event));

export default middleware;
