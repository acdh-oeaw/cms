export interface CmsConfig {
	name: string;
}

export interface Cms {
	readonly config: CmsConfig;
}

export function createCms(config: CmsConfig): Cms {
	return { config };
}
