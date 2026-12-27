"use client";

/**
 * What the pages of the admin ui show, for pages of the app itself which combine it with something else. The props are
 * those returned by the functions in `pages.ts`.
 */

export { MediaUploader } from "../components/media-uploader.tsx";
export { CollectionView } from "./collection.tsx";
export { DashboardView } from "./dashboard.tsx";
export { LoginView } from "./login.tsx";
export { MediaDetails } from "./media-details.tsx";
export { MediaGrid, type MediaGridProps } from "./media-grid.tsx";
