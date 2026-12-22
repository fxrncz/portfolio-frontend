/*
 * Résumé content: the PDF résumé (Dec 2026) merged with the work on the
 * Projects page, so both pages tell the same, current story.
 */

export const PROFILE = {
  name: "Francis Sua Oliver",
  role: "Full-Stack Developer",
  updated: "December 2026",
  statement:
    "I'm a full-stack developer working across web and mobile. I lead development of Pindot at PressItNow Co., a ride-hailing app for tricycle drivers and passengers in the Philippine provinces. I build React Native apps on Firebase and Google Cloud, Next.js frontends and Spring Boot APIs, and I design the interfaces they run on.",
};

export const CONTACT = [
  { label: "Email", value: "contact@francisoliver.site", href: "mailto:contact@francisoliver.site" },
  { label: "Phone", value: "0994 915 1932", href: "tel:+639949151932" },
  { label: "LinkedIn", value: "in/fxrncz", href: "https://www.linkedin.com/in/fxrncz/" },
  { label: "GitHub", value: "github.com/fxrncz", href: "https://github.com/fxrncz" },
] as const;

/** Big numbers under the profile. `value` is what the counter lands on. */
export const STATS = [
  { value: 1.41, decimals: 2, suffix: "", label: "CGWA, Cum Laude", note: "BS Information Technology" },
  { value: 6, decimals: 0, pad: 2, suffix: "", label: "Products shipped", note: "Apps and websites in production" },
  { value: 74, decimals: 0, suffix: "%", label: "Student confidence", note: "CourseFinder, up from 18%" },
  { value: 3, decimals: 0, pad: 2, suffix: "", label: "Certifications", note: "SAP, Oracle and STI" },
] as const;

export type Metric = { label: string; from: number; to: number; better: "up" | "down" };

export type Entry = {
  id: string;
  /** Short name in the sticky index. */
  short: string;
  role: string;
  org: string;
  type: string;
  period: string;
  current?: boolean;
  bullets: string[];
  stack: string[];
  /** Slug of the matching case study on the Projects page. */
  project?: string;
  metrics?: Metric[];
};

export const EXPERIENCE: Entry[] = [
  {
    id: "pindot",
    short: "Pindot",
    role: "Lead Developer",
    org: "PressItNow Co. — Pindot",
    type: "Lead role",
    period: "Sep 2026 — Present",
    current: true,
    bullets: [
      "Took over as lead developer of Pindot, a ride-hailing app for tricycle drivers and passengers in the Philippine provinces, live since 2024.",
      "Revamped the app end to end: a redesigned interface, reworked booking and payment flows, and faster day-to-day processes.",
      "Tightened security around accounts, identity checks and payments, with ID scanning, selfie liveness checks and SMS OTP verification.",
      "Moved the critical logic for bookings, payments and notifications into Cloud Functions, so it runs on the server, not the phone.",
    ],
    stack: ["React Native", "Expo", "TypeScript", "Firebase", "Google Maps Platform", "AWS Rekognition", "Xendit"],
    project: "pindot",
  },
  {
    id: "borneo",
    short: "Borneo Petroleum",
    role: "Web Designer & Developer",
    org: "Borneo Petroleum Energy Holdings",
    type: "Project",
    period: "May 2026",
    bullets: [
      "Designed and built the promotional website for a bulk diesel supplier across Southeast Asia: a dark, editorial look with warm gold accents.",
      "Structured the story across Home, About, Products & Services, Supply Chain and Contact, from the product line to how fuel reaches the client.",
      "Delivered quote and contact requests straight to the team, so buyers can reach out in a few clicks.",
    ],
    stack: ["Next.js", "Spring Boot", "Vercel", "Railway"],
    project: "borneo-petroleum",
  },
  {
    id: "pressitnow",
    short: "PressItNow Co.",
    role: "Full-Stack Developer",
    org: "PressItNow Co.",
    type: "Internship",
    period: "Feb 2026 — May 2026",
    bullets: [
      "Engineered a customer support and communication platform with Next.js and Spring Boot, streamlining conversations between customers and company representatives.",
      "Designed and built the company website: visual direction, UI/UX flow, marketing pages and analytics.",
      "Worked with executives, stakeholders and external partners in strategy meetings, turning business requirements into technical solutions.",
      "Integrated frontend interfaces with backend services and optimized workflows, improving reliability and supporting the company's digital transformation.",
    ],
    stack: ["Next.js", "Spring Boot", "Vercel", "Railway"],
    project: "pressitnow",
  },
  {
    id: "vapecentral",
    short: "VapeCentral",
    role: "Full-Stack Developer",
    org: "VapeCentral",
    type: "Contract",
    period: "Oct 2025 — Nov 2025",
    bullets: [
      "Architected a point-of-sale and inventory management system for retail, centralizing sales and stock in one place.",
      "Automated order tracking, email notifications and digital receipts, cutting manual admin work and speeding up transactions.",
      "Built secure API and database integrations that keep data in sync across every module.",
      "Delivered a production-ready system with real-time sales monitoring for day-to-day operations.",
    ],
    stack: ["Next.js", "Spring Boot", "Vercel", "Railway"],
    project: "vapecentral",
  },
  {
    id: "ffc",
    short: "FFC Dental Clinic",
    role: "Full-Stack Developer",
    org: "FFC Appointment & Queueing System",
    type: "Contract",
    period: "Jun 2025 — Nov 2025",
    bullets: [
      "Designed and built an appointment scheduling and queue management system for a dental clinic, with separate views for admins, doctors and patients.",
      "Integrated automated SMS and email notifications that reduce missed appointments.",
      "Built RESTful APIs and database-driven workflows for appointments, queue tracking and administration.",
      "Launched and maintained it in production, improving patient flow and cutting manual scheduling.",
    ],
    stack: ["Next.js", "Spring Boot", "Vercel", "Railway"],
    project: "ffc-dental",
  },
  {
    id: "coursefinder",
    short: "CourseFinder",
    role: "Full-Stack Developer",
    org: "CourseFinder",
    type: "Capstone project",
    period: "Feb 2025 — Oct 2025",
    bullets: [
      "Engineered a personality-based career guidance platform using the MBTI and RIASEC frameworks, recommending courses, careers and learning paths to Senior High School students.",
      "Designed a user experience that helped over 80% of users better understand and navigate their academic and career paths.",
    ],
    metrics: [
      { label: "Confidence in course selection", from: 18, to: 74, better: "up" },
      { label: "Indecisiveness", from: 70, to: 26, better: "down" },
    ],
    stack: ["Next.js", "Spring Boot", "PostgreSQL"],
    project: "coursefinder",
  },
];

export const EDUCATION = {
  school: "STI College Cubao",
  degree: "BS Information Technology",
  honor: "Cum Laude",
  grade: "1.41 CGWA",
  coursework: [
    "Web & Mobile Development",
    "Software Development",
    "Database Management",
    "Database Systems",
    "System Integration & Architecture",
    "Information Assurance & Security",
  ],
};

export const CERTIFICATIONS = [
  { name: "SAP Certified Associate — Back-End Developer — ABAP Cloud", issuer: "SAP", date: "Dec 2025" },
  { name: "Java Fundamentals", issuer: "Oracle", date: "Jun 2023" },
  { name: "System Administration", issuer: "STI College", date: "Jun 2023" },
];

export const SKILLS: { group: string; items: string[] }[] = [
  { group: "Languages", items: ["Java", "TypeScript", "JavaScript", "C#", "Python", "SQL", "Dart", "Kotlin"] },
  {
    group: "Frameworks",
    items: ["Spring Boot", "Next.js", "React", "React Native", "Expo", "Node.js", "Django", "Flutter", "Tailwind CSS", "GSAP", "Lenis", "Java Swing"],
  },
  {
    group: "Cloud & services",
    items: ["Firebase", "Google Cloud", "Google Maps Platform", "AWS Rekognition", "Xendit", "Vercel", "Railway"],
  },
  { group: "Databases", items: ["PostgreSQL", "MySQL", "SQL Server", "Firestore"] },
  { group: "Web", items: ["HTML5", "CSS3", "REST APIs"] },
  {
    group: "Tools",
    items: ["Git", "GitHub", "Bash", "Linux", "VS Code", "Android Studio", "Eclipse", "NetBeans"],
  },
  {
    group: "AI-assisted",
    items: ["Cursor", "Claude", "Gemini", "Codex", "Augment", "Stitch", "Antigravity", "ChatGPT"],
  },
];

export const pad2 = (n: number) => String(n).padStart(2, "0");
