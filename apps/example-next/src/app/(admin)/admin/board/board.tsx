"use client";

import { Badge, Button, Note } from "@acdh-oeaw/cms/admin/components";
import { formatDateTime, getErrorMessage } from "@acdh-oeaw/cms/admin/messages";
import type { DashboardProps } from "@acdh-oeaw/cms/admin/pages";
import { type ApiResult, createEntryClient } from "@acdh-oeaw/cms/editor";
import { type ReactNode, useState } from "react";
import {
	Dialog,
	Button as DragButton,
	GridList,
	GridListItem,
	Heading,
	I18nProvider,
	Modal,
	ModalOverlay,
	isTextDropItem,
	useDragAndDrop,
} from "react-aria-components";

import styles from "./board.module.css";

type Draft = DashboardProps["drafts"][number];
type ColumnId = "draft" | "published" | "review";

interface CardItem {
	id: string;
	draft: Draft;
	column: ColumnId;
	/** Of the draft. Every change to it returns a new one, which the next change is based on. */
	revision: string;
	isPending: boolean;
}

interface Column {
	id: ColumnId;
	label: string;
	empty: string;
	/** Where cards can come from. */
	accepts: ReadonlyArray<ColumnId>;
}

/** Cards carry the column they are from as their type, so that other columns can tell whether to accept them. */
const getDragType = (column: ColumnId): string => `application/x-cms-board-${column}`;

function getColumns(canPublish: boolean): Array<Column> {
	return [
		{ id: "draft", label: "Draft", empty: "No drafts.", accepts: ["review"] },
		{ id: "review", label: "In review", empty: "Nothing to review.", accepts: ["draft"] },
		{
			id: "published",
			label: "Published",
			empty: canPublish ? "Drop a draft here to publish it." : "Only editors can publish.",
			accepts: canPublish ? ["draft", "review"] : [],
		},
	];
}

function move(card: CardItem, column: ColumnId): Promise<ApiResult<{ revision: string }>> {
	const client = createEntryClient(card.draft.target);
	const { revision } = card;

	switch (column) {
		case "draft": {
			return client.withdrawReview({ revision });
		}

		case "published": {
			return client.publish({ revision });
		}

		case "review": {
			return client.requestReview({ revision });
		}
	}
}

function getMoveError(card: CardItem, error: Parameters<typeof getErrorMessage>[0]): string {
	const { label } = card.draft;

	switch (error.code) {
		case "entry-changed":
		case "no-draft":
		case "publish-conflict": {
			return `“${label}” was changed by someone else in the meantime. Reload the page to see the latest version.`;
		}

		case "invalid-entry": {
			return `“${label}” is not complete yet. Open it to see what is missing.`;
		}

		default: {
			return `“${label}” was not moved. ${getErrorMessage(error)}`;
		}
	}
}

export interface BoardProps {
	drafts: ReadonlyArray<Draft>;
	/** Only for what to offer: the api checks the role itself. */
	canPublish: boolean;
}

export function Board(props: BoardProps): ReactNode {
	const { drafts, canPublish } = props;

	const [cards, setCards] = useState(() =>
		drafts.map((draft): CardItem => {
			return {
				id: draft.href,
				draft,
				column: draft.review != null ? "review" : "draft",
				revision: draft.revision,
				isPending: false,
			};
		}),
	);
	const [error, setError] = useState<string>();
	/** Publishing changes the website, so it has to be confirmed. */
	const [confirming, setConfirming] = useState<CardItem>();

	function update(id: string, changes: Partial<CardItem>): void {
		setCards((cards) => cards.map((card) => (card.id === id ? { ...card, ...changes } : card)));
	}

	async function moveCard(card: CardItem, column: ColumnId): Promise<void> {
		setError(undefined);
		/** Shown right away, and moved back if it fails. */
		update(card.id, { column, isPending: true });

		const result = await move(card, column).catch(() => {
			return { ok: false, error: { code: "network" } } as const;
		});

		if (result.ok) {
			update(card.id, {
				/** Who requested a review before does not apply anymore. */
				draft: { ...card.draft, review: undefined },
				revision: result.data.revision,
				isPending: false,
			});
		} else {
			update(card.id, { column: card.column, isPending: false });
			setError(getMoveError(card, result.error));
		}
	}

	function onDrop(id: string, column: ColumnId): void {
		const card = cards.find((card) => card.id === id);

		if (card == null || card.isPending || card.column === column) {
			return;
		}

		if (column === "published") {
			setConfirming(card);
		} else {
			void moveCard(card, column);
		}
	}

	return (
		/** The admin ui is in english, independent of the browser's language. */
		<I18nProvider locale="en-GB">
			<div role="alert">{error != null && <Note intent="danger">{error}</Note>}</div>

			<div className={styles.board}>
				{getColumns(canPublish).map((column) => (
					<BoardColumn
						key={column.id}
						column={column}
						cards={cards.filter((card) => card.column === column.id)}
						onDrop={onDrop}
					/>
				))}
			</div>

			<ModalOverlay
				className={styles.overlay!}
				isOpen={confirming != null}
				onOpenChange={() => {
					setConfirming(undefined);
				}}
			>
				<Modal className={styles.modal!}>
					<Dialog role="alertdialog" className={styles.dialog!}>
						<Heading slot="title" className={styles.dialogTitle!}>
							{`Publish “${confirming?.draft.label ?? ""}”?`}
						</Heading>
						<p>The draft will replace what is on the website, in all languages.</p>
						<div className={styles.actions}>
							<Button
								intent="outline"
								onPress={() => {
									setConfirming(undefined);
								}}
							>
								Cancel
							</Button>
							<Button
								onPress={() => {
									setConfirming(undefined);

									if (confirming != null) {
										void moveCard(confirming, "published");
									}
								}}
							>
								Publish
							</Button>
						</div>
					</Dialog>
				</Modal>
			</ModalOverlay>
		</I18nProvider>
	);
}

interface BoardColumnProps {
	column: Column;
	cards: ReadonlyArray<CardItem>;
	onDrop: (id: string, column: ColumnId) => void;
}

function BoardColumn(props: BoardColumnProps): ReactNode {
	const { column, cards, onDrop } = props;

	const type = getDragType(column.id);
	const acceptedTypes = column.accepts.map(getDragType);
	const headingId = `board-${column.id}`;

	const { dragAndDropHooks } = useDragAndDrop({
		/** What is published can only be changed in the editor. */
		getItems:
			column.id !== "published"
				? (keys) =>
						[...keys].map((key) => {
							return {
								[type]: String(key),
								"text/plain": cards.find((card) => card.id === key)?.draft.label ?? "",
							};
						})
				: undefined,
		acceptedDragTypes: acceptedTypes,
		getAllowedDropOperations: () => ["move"],
		/** On the column as a whole: cards have no order which could be stored. */
		async onRootDrop(event) {
			for (const item of event.items) {
				const itemType = isTextDropItem(item)
					? acceptedTypes.find((type) => item.types.has(type))
					: undefined;

				if (isTextDropItem(item) && itemType != null) {
					// oxlint-disable-next-line no-await-in-loop
					onDrop(await item.getText(itemType), column.id);
				}
			}
		},
	});

	return (
		<section aria-labelledby={headingId} className={styles.column}>
			<h2 id={headingId} className={styles.columnTitle}>
				{column.label}
				<Badge intent="secondary">{cards.length}</Badge>
			</h2>
			<GridList
				aria-labelledby={headingId}
				className={styles.cards!}
				items={cards}
				dragAndDropHooks={dragAndDropHooks}
				renderEmptyState={() => <p className={styles.empty}>{column.empty}</p>}
			>
				{(card) => (
					<GridListItem
						textValue={card.draft.label}
						href={card.draft.href}
						className={styles.card!}
						data-pending={card.isPending || undefined}
					>
						{column.id !== "published" && (
							<DragButton slot="drag" className={styles.handle!}>
								<span aria-hidden="true">⠿</span>
							</DragButton>
						)}
						<div className={styles.content}>
							<span className={styles.label}>{card.draft.label}</span>
							<span className={styles.details}>{card.draft.section ?? "Site"}</span>
							{column.id === "review" && card.draft.review != null && (
								/** In the time zone of the server, which the browser may not be in when hydrating. */
								<span className={styles.details} suppressHydrationWarning={true}>
									{`Requested by ${card.draft.review.requestedBy}, ${formatDateTime(card.draft.review.requestedAt)}`}
								</span>
							)}
						</div>
					</GridListItem>
				)}
			</GridList>
		</section>
	);
}
