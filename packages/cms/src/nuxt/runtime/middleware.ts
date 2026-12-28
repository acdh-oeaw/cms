import { type EventHandler, defineEventHandler } from "h3";
import { cms } from "virtual:acdh-cms/server";

import { guard } from "../guard.ts";

const middleware: EventHandler = defineEventHandler((event) => guard(cms, event));

export default middleware;
