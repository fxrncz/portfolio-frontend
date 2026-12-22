import type { Metadata } from "next";
import GalleryPageClient from "./GalleryPageClient";

export const metadata: Metadata = {
  title: "Gallery | Francis Oliver",
  description: "Francis Oliver — Gallery: random shots of the sky.",
};

export default function GalleryPage() {
  return <GalleryPageClient />;
}
