import { extendTailwindMerge } from "tailwind-merge";
import { createTV } from "tailwind-variants";

/**
 * All classes of the admin ui start with `cms:`, see `admin.css`, so that apps can use tailwind on admin pages of their
 * own. Always import these from here: the originals do not know the prefix, and would keep conflicting classes.
 */

export const twMerge = extendTailwindMerge({ prefix: "cms" });

export const tv = createTV({ twMerge });
