import type { Metadata } from "next";
import { ShowcaseClientLoader } from "@/components/showcase/ShowcaseClientLoader";

export const metadata: Metadata = {
  title: "The Collection — 3D Product Showcase",
  description:
    "Interactive, scroll-driven 3D showcase featuring five real product models before entering the analytics dashboard.",
};

export default function ShowcasePage() {
  return <ShowcaseClientLoader />;
}
