"use client";

import { Button } from "@acdh-oeaw/cms/admin/components";
import { BlockField } from "@acdh-oeaw/cms/admin/components/block-editor";
import { getNestedIssues } from "@acdh-oeaw/cms/editor";
import { useBlockForm } from "@acdh-oeaw/cms/react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";

import type { imageHotspots } from "./config.ts";
import styles from "./image-hotspots-editor.module.css";

interface Position {
	x: number;
	y: number;
}

function toPercent(value: number): number {
	return Math.round(Math.min(Math.max(value, 0), 100) * 10) / 10;
}

const arrowKeys: Readonly<Record<string, Position>> = {
	ArrowDown: { x: 0, y: 1 },
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
};

/** Places hotspots by clicking on the image, and dragging them, instead of entering their positions. */
export function ImageHotspotsEditor(): ReactNode {
	const { value, issues, showIssues, update, getMedia } = useBlockForm<typeof imageHotspots>();
	const [selected, setSelected] = useState<number>();
	/** Only saved at the end, so that all of the movement is undone at once. */
	const [dragged, setDragged] = useState<Position & { index: number }>();
	const canvasRef = useRef<HTMLDivElement>(null);

	const image = getMedia(value.image);
	const hotspots = value.hotspots ?? [];

	function getPosition(event: { clientX: number; clientY: number }): Position {
		const { height, left, top, width } = canvasRef.current!.getBoundingClientRect();

		return {
			x: toPercent(((event.clientX - left) / width) * 100),
			y: toPercent(((event.clientY - top) / height) * 100),
		};
	}

	function add(position: Position): void {
		setSelected(hotspots.length);
		update((current) => {
			return {
				...current,
				hotspots: [...(current.hotspots ?? []), { label: "", text: "", ...position }],
			};
		});
	}

	function move(index: number, position: Position): void {
		update((current) => {
			return {
				...current,
				hotspots: current.hotspots?.map((hotspot, i) =>
					i === index ? { ...hotspot, ...position } : hotspot,
				),
			};
		});
	}

	function remove(index: number): void {
		setSelected(undefined);
		update((current) => {
			return { ...current, hotspots: current.hotspots?.filter((_, i) => i !== index) };
		});
	}

	function onKeyDown(event: KeyboardEvent, index: number): void {
		const direction = arrowKeys[event.key];
		const hotspot = hotspots[index];

		if (direction == null || hotspot == null) {
			return;
		}

		event.preventDefault();
		move(index, {
			x: toPercent((hotspot.x ?? 0) + direction.x),
			y: toPercent((hotspot.y ?? 0) + direction.y),
		});
	}

	function onPointerDown(event: PointerEvent<HTMLButtonElement>, index: number): void {
		event.currentTarget.setPointerCapture(event.pointerId);
		setSelected(index);
	}

	function onPointerMove(event: PointerEvent<HTMLButtonElement>, index: number): void {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			setDragged({ index, ...getPosition(event) });
		}
	}

	function onPointerUp(): void {
		if (dragged != null) {
			move(dragged.index, { x: dragged.x, y: dragged.y });
			setDragged(undefined);
		}
	}

	return (
		<div className={styles.editor}>
			<BlockField path={["image"]} />
			{image != null && (
				<>
					<div ref={canvasRef} className={styles.canvas}>
						{/* The original, whose size does not matter here. The button below does the same with the keyboard. */}
						<img
							src={image.url}
							alt=""
							width={image.width}
							height={image.height}
							draggable={false}
							className={styles.image}
							onClick={(event) => {
								add(getPosition(event));
							}}
						/>
						{hotspots.map((hotspot, index) => {
							const { x = 0, y = 0 } = dragged?.index === index ? dragged : hotspot;

							return (
								<button
									key={index}
									type="button"
									aria-label={`Hotspot ${String(index + 1)}: ${hotspot.label ?? ""}`}
									aria-pressed={selected === index}
									data-invalid={
										showIssues && getNestedIssues(issues, `hotspots.${String(index)}`).length > 0
									}
									className={styles.hotspot}
									style={{ left: `${String(x)}%`, top: `${String(y)}%` }}
									onClick={() => {
										setSelected(index);
									}}
									onKeyDown={(event) => {
										onKeyDown(event, index);
									}}
									onPointerDown={(event) => {
										onPointerDown(event, index);
									}}
									onPointerMove={(event) => {
										onPointerMove(event, index);
									}}
									onPointerUp={onPointerUp}
									onPointerCancel={() => {
										setDragged(undefined);
									}}
								>
									{index + 1}
								</button>
							);
						})}
					</div>
					<p className={styles.hint}>
						Click on the image to add a hotspot. Drag it, or use the arrow keys, to move it.
					</p>
				</>
			)}
			{selected != null && hotspots[selected] != null && (
				<BlockField key={selected} path={["hotspots", selected]} />
			)}
			<div className={styles.actions}>
				<Button
					intent="outline"
					size="sm"
					onPress={() => {
						add({ x: 50, y: 50 });
					}}
				>
					Add hotspot
				</Button>
				{selected != null && hotspots[selected] != null && (
					<Button
						intent="plain"
						size="sm"
						onPress={() => {
							remove(selected);
						}}
					>
						Remove hotspot {selected + 1}
					</Button>
				)}
			</div>
		</div>
	);
}

/** Shown while the form is closed. */
export function ImageHotspotsPreview(): ReactNode {
	const { value, getMedia } = useBlockForm<typeof imageHotspots>();
	const image = getMedia(value.image);

	if (image == null) {
		return <p className={styles.hint}>No image selected.</p>;
	}

	return (
		<div className={styles.canvas}>
			<img
				src={image.url}
				alt={image.label}
				width={image.width}
				height={image.height}
				className={styles.thumbnail}
			/>
			{value.hotspots?.map(({ x = 0, y = 0 }, index) => (
				<span
					key={index}
					className={styles.marker}
					style={{ left: `${String(x)}%`, top: `${String(y)}%` }}
				/>
			))}
		</div>
	);
}
