import type { Metadata } from "next";
import ProjectsPageClient from "./ProjectsPageClient";

export const metadata: Metadata = {
  title: "Projects | Francis Oliver",
  description:
    "Francis Oliver — Projects: Pindot, PressItNow Co., Borneo Petroleum, CourseFinder, VapeCentral and FFC Dental Clinic.",
};

export default function ProjectsPage() {
  return <ProjectsPageClient />;
}
