"use client";

/**
 * Components for admin pages of the app itself, so that these look like the rest of the admin ui. Everything here is
 * public api, unlike the components it is built with, so add to it deliberately.
 */

export { LinkButton, type LinkButtonProps } from "./link-button.tsx";
export { PageHeader, type PageHeaderProps } from "./page-header.tsx";
export { PageLoader } from "./page-loader.tsx";
export { StatsTable, type StatsTableProps } from "./stats-table.tsx";
export { Table, type TableColumn, type TableProps } from "./table.tsx";
export { Badge, type BadgeProps } from "./ui/badge.tsx";
export { Button, type ButtonProps } from "./ui/button.tsx";
export { Card, CardContent, CardFooter, CardHeader } from "./ui/card.tsx";
export { Heading, type HeadingProps } from "./ui/heading.tsx";
export { Note, type NoteProps } from "./ui/note.tsx";
export { Text, TextLink } from "./ui/text.tsx";
