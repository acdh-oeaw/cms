/**
 * For problems which are not shown to anyone in detail. Whatever is thrown to the framework is logged there instead.
 * `console` is one, and most other loggers only need their arguments in another order.
 */
export interface Logger {
	/** Something failed. */
	error: (message: string, error: unknown) => void;
	/** Something failed, but is expected to recover by itself. */
	warn: (message: string, error: unknown) => void;
}

/** The one passed to `createCms()`, or else the framework's. */
export function getLogger(cms: { logger?: Logger }, context: { logger?: Logger } = {}): Logger {
	return cms.logger ?? context.logger ?? console;
}
