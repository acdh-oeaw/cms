import { type ReactNode, useEffect, useMemo, useRef } from "react";

import type { EditorTarget } from "../../editor/client.ts";
import type { EntryEditor } from "../../editor/entry-editor.ts";
import { useEntryHistory } from "../../react/use-entry-history.ts";
import { formatDateTime, getErrorMessage } from "../shared/messages.ts";
import { ChangesList } from "./changes-list.tsx";
import { Badge } from "./ui/badge.tsx";
import { Button } from "./ui/button.tsx";
import { ModalBody, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "./ui/modal.tsx";
import { Note } from "./ui/note.tsx";
import { Text } from "./ui/text.tsx";

/** The content of a dialog with the published versions of an entry, to compare, and restore. Loads them when shown. */
export function EntryHistory(props: {
	target: EditorTarget;
	editor: Pick<
		EntryEditor,
		"collectionLabels" | "getMissingReferences" | "getRestoreChanges" | "restore"
	>;
	close: () => void;
}): ReactNode {
	const { target, editor, close } = props;
	const { versions, hasMore, isLoading, selected, error, load, loadMore, select } =
		useEntryHistory(target);
	const { collectionLabels, getMissingReferences, getRestoreChanges, restore } = editor;

	useEffect(() => {
		void load();
		// oxlint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	/** The button which was pressed goes away, and without any focus, the dialog would not close with Escape. */
	const contentRef = useRef<HTMLDivElement>(null);
	const selectedRevision = selected?.version.revision;
	useEffect(() => {
		contentRef.current?.focus({ preventScroll: true });
	}, [selectedRevision]);

	const changes = useMemo(
		() => (selected?.data !== undefined ? getRestoreChanges(selected.data) : []),
		[selected, getRestoreChanges],
	);

	const missing = useMemo(
		() => (selected != null && changes.length > 0 ? getMissingReferences(selected.data) : []),
		[selected, changes, getMissingReferences],
	);

	return (
		<>
			<ModalHeader>
				<ModalTitle>
					{selected != null ? `Version of ${formatDateTime(selected.version.at)}` : "History"}
				</ModalTitle>
				<ModalDescription>
					{selected != null
						? `By ${selected.version.author}. This is what restoring it would change in the editor, where you can check it before you save.`
						: "All published versions of this entry."}
				</ModalDescription>
			</ModalHeader>
			{/* Starts at the top again, instead of where the list was scrolled to. */}
			<ModalBody key={selectedRevision}>
				<div
					ref={contentRef}
					tabIndex={-1}
					aria-busy={isLoading}
					className="cms:flex cms:flex-col cms:gap-4 cms:outline-hidden"
				>
					{error != null && (
						<Note intent="danger" role="alert">
							{getErrorMessage(error)}
						</Note>
					)}
					{selected != null ? (
						selected.data === undefined ? (
							<Text>The entry was deleted with this version.</Text>
						) : (
							<>
								{missing.length > 0 && (
									<Note intent="warning">
										{`This version uses entries which are not published, or do not exist anymore: ${missing
											.map(
												({ collection, id }) =>
													`${collectionLabels[collection] ?? collection} “${id}”`,
											)
											.join(", ")}. The website leaves them out.`}
									</Note>
								)}
								<ChangesList changes={changes} />
							</>
						)
					) : (
						<>
							{versions == null && isLoading && <Text>Loading…</Text>}
							{versions?.length === 0 && <Text>There are no published versions.</Text>}
							{versions != null && versions.length > 0 && (
								<ul className="cms:flex cms:flex-col cms:divide-y cms:divide-border">
									{versions.map((version, index) => (
										<li
											key={version.revision}
											className="cms:flex cms:flex-wrap cms:items-center cms:justify-between cms:gap-3 cms:py-3 cms:text-sm/6"
										>
											<div className="cms:min-inline-0">
												<div className="cms:flex cms:flex-wrap cms:items-center cms:gap-2">
													<time dateTime={version.at} className="cms:font-medium">
														{formatDateTime(version.at)}
													</time>
													{index === 0 && <Badge intent="success">Published now</Badge>}
												</div>
												<div className="cms:text-muted-fg">{version.author}</div>
											</div>
											<Button
												size="sm"
												intent="outline"
												isDisabled={isLoading}
												aria-label={`Compare version of ${formatDateTime(version.at)}`}
												onPress={() => {
													void select(version);
												}}
											>
												Compare
											</Button>
										</li>
									))}
								</ul>
							)}
							{hasMore && (
								<Button
									intent="outline"
									className="cms:self-start"
									isDisabled={isLoading}
									onPress={() => {
										void loadMore();
									}}
								>
									Show earlier versions
								</Button>
							)}
						</>
					)}
				</div>
			</ModalBody>
			<ModalFooter>
				{selected != null ? (
					<>
						<Button
							intent="outline"
							onPress={() => {
								void select(undefined);
							}}
						>
							Back
						</Button>
						<Button
							isDisabled={changes.length === 0}
							onPress={() => {
								restore(selected.data);
								close();
							}}
						>
							Restore in editor
						</Button>
					</>
				) : (
					<Button intent="outline" onPress={close}>
						Close
					</Button>
				)}
			</ModalFooter>
		</>
	);
}
