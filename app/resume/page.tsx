import type { Metadata } from "next";
import ResumePageClient from "./ResumePageClient";

export const metadata: Metadata = {
  title: "Resume | Francis Oliver",
  description:
    "Francis Sua Oliver — Full-Stack Developer. Experience, education, certifications and skills.",
};

export default function ResumePage() {
  return <ResumePageClient />;
}
