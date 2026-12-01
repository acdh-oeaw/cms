import { createCms } from "@acdh-oeaw/cms";

const cms = createCms({ name: "example" });

console.log(`CMS "${cms.config.name}" initialised.`);
