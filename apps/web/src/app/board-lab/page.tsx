import type { Metadata } from "next";
import { BoardLab } from "./BoardLab";

export const metadata: Metadata = {
  title: "Board lab",
  robots: { index: false, follow: false },
};

/**
 * The scene engine's dev route, in the shape of `app/bone-capture/` and `app/style-sheet/`.
 *
 * Server component only for the metadata — `robots: noindex`, because this is a developer surface
 * on a public repo's app and nothing here is for a student. Everything else is client state.
 */
export default function BoardLabPage() {
  return <BoardLab />;
}
