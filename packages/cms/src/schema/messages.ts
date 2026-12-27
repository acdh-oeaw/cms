import * as v from "valibot";

/**
 * Why a value is not valid, for the admin ui to describe, in any language. Only `custom` ones are texts: the messages of
 * validations in the config of the app.
 */
export type IssueReason =
	| { code: "custom"; message: string }
	| { code: "date" }
	| { code: "datetime" }
	| { code: "duplicates" }
	| { code: "email" }
	| { code: "integer" }
	/** Anything else. `expected` is technical, e.g. `string`, or `>=1`. */
	| { code: "invalid"; expected?: string }
	/** Not a url, or path, which links can lead to. */
	| { code: "link" }
	/** Characters, or items. */
	| { code: "max-length"; max: number }
	| { code: "min-length"; min: number }
	/** An entry, or a section which lacks a language the entry is translated to. */
	| { code: "not-translated" }
	| { code: "option" }
	/** The value of a field which cannot be edited was changed. */
	| { code: "read-only" }
	| { code: "required" }
	/** Only lowercase letters, digits, and single hyphens. */
	| { code: "slug" }
	| { code: "url" };

/**
 * A separate valibot language, for which messages are encoded reasons - so that other validation, e.g. of environment
 * variables, keeps valibot's messages. Pass `{ lang: issueReasonsLang }` to parse, and read them with `getIssueReason()`.
 */
export const issueReasonsLang = "cms-issue-reasons";

const prefix = "cms-issue:";

function encode(reason: IssueReason): string {
	return `${prefix}${JSON.stringify(reason)}`;
}

/** Messages which are set in the config are kept as they are. */
export function getIssueReason(issue: { message: string }): IssueReason {
	const { message } = issue;

	return message.startsWith(prefix)
		? (JSON.parse(message.slice(prefix.length)) as IssueReason)
		: { code: "custom", message };
}

/** For validations of the package itself. The message is for errors outside of the admin ui, e.g. of the reader. */
export function createMessage(
	reason: IssueReason,
	message: string,
): (issue: { lang?: string | undefined }) => string {
	return (issue) => (issue.lang === issueReasonsLang ? encode(reason) : message);
}

function getInvalidReason(issue: v.BaseIssue<unknown>): IssueReason {
	return { code: "invalid", ...(issue.expected != null ? { expected: issue.expected } : {}) };
}

v.setSchemaMessage(
	(issue) =>
		encode(
			issue.received === "undefined" || issue.received === '""'
				? { code: "required" }
				: getInvalidReason(issue),
		),
	issueReasonsLang,
);
v.setGlobalMessage((issue) => encode(getInvalidReason(issue)), issueReasonsLang);

v.setSpecificMessage(
	v.minLength,
	(issue) =>
		encode(
			issue.requirement === 1
				? { code: "required" }
				: { code: "min-length", min: issue.requirement },
		),
	issueReasonsLang,
);
v.setSpecificMessage(
	v.maxLength,
	(issue) => encode({ code: "max-length", max: issue.requirement }),
	issueReasonsLang,
);
v.setSpecificMessage(v.nonEmpty, () => encode({ code: "required" }), issueReasonsLang);
v.setSpecificMessage(v.email, () => encode({ code: "email" }), issueReasonsLang);
v.setSpecificMessage(v.url, () => encode({ code: "url" }), issueReasonsLang);
v.setSpecificMessage(v.isoDate, () => encode({ code: "date" }), issueReasonsLang);
v.setSpecificMessage(v.isoTimestamp, () => encode({ code: "datetime" }), issueReasonsLang);
v.setSpecificMessage(v.integer, () => encode({ code: "integer" }), issueReasonsLang);
v.setSpecificMessage(v.picklist, () => encode({ code: "option" }), issueReasonsLang);
