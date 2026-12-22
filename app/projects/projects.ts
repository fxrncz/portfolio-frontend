export type ProjectImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type ProjectLink = { label: string; href: string };

export type Project = {
  slug: string;
  name: string;
  /** One line under the name in the index and the case study. */
  kind: string;
  /** Short label shown in the index row. */
  year: string;
  role: string;
  timeline: string;
  platform: string;
  current?: boolean;
  summary: string;
  description: string[];
  highlights: string[];
  stack: string[];
  links: ProjectLink[];
  /** "phone" screens are shown as a row of devices; "web" as browser frames. */
  device: "phone" | "web";
  images: ProjectImage[];
};

export type ProjectGroup = {
  id: "professional" | "freelance";
  letter: string;
  title: string;
  note: string;
  projects: Project[];
};

const web = (src: string, alt: string, width = 1902, height = 946): ProjectImage => ({
  src,
  alt,
  width,
  height,
});
const phone = (src: string, alt: string): ProjectImage => ({ src, alt, width: 1179, height: 2556 });

const WEB_STACK = ["Next.js", "Spring Boot", "Vercel", "Railway"];

export const PROJECT_GROUPS: ProjectGroup[] = [
  {
    id: "professional",
    letter: "A",
    title: "Professional",
    note: "Company work",
    projects: [
      {
        slug: "pindot",
        name: "Pindot",
        kind: "Ride-hailing app for tricycles",
        year: "2024 — Now",
        role: "Lead Developer",
        timeline: "2024 — Present · Lead since Sept 2026",
        platform: "Mobile · Android & iOS",
        current: true,
        summary:
          "A ride-hailing app built for the tricycle drivers and passengers of the Philippine provinces.",
        description: [
          "Pindot brings ride-hailing to the vehicle that actually moves people around the provinces: the tricycle. Passengers book a ride (Pasakay), send a parcel (Padala) or get something bought for them (Pabili) from a single home screen, while drivers and merchants run their side of the trip from the same app.",
          "The app has been live since 2024. In September 2026 I took it over as lead developer and revamped it end to end: a redesigned interface, reworked booking and payment flows, faster day-to-day processes, and tighter security around accounts, identity checks and payments.",
        ],
        highlights: [
          "One home screen for rides, parcel delivery and errands, with live maps, place search and routing.",
          "Pitaka, a built-in wallet for topping up, sending, receiving and paying for trips.",
          "Separate onboarding for passengers, drivers and merchants, with ID scanning, selfie liveness checks and SMS OTP verification.",
          "Cloud Functions behind bookings, payments and notifications, so the critical logic runs on the server, not the phone.",
          "Rewards raffles and push notifications that keep riders coming back.",
        ],
        stack: [
          "React Native",
          "Expo",
          "TypeScript",
          "Firebase Auth",
          "Firestore",
          "Cloud Functions",
          "Cloud Storage",
          "Google Maps Platform",
          "AWS Rekognition",
          "Xendit",
        ],
        links: [
          {
            label: "Google Play",
            href: "https://play.google.com/store/apps/details?id=com.owel.buddy",
          },
        ],
        device: "phone",
        images: [
          phone("/assets/pd2.webp", "Pindot home screen with the Pitaka wallet balance and the Pasakay, Padala and Pabili services"),
          phone("/assets/pd3.webp", "Pindot sign-up screen for choosing passenger, driver or merchant"),
          phone("/assets/pd1.webp", "Pindot splash screen with the logo on blue"),
        ],
      },
      {
        slug: "pressitnow",
        name: "PressItNow Co.",
        kind: "Company website",
        year: "2026",
        role: "Design, UI/UX & Development",
        timeline: "February 2026",
        platform: "Web",
        summary: "The promotional website for PressItNow Co., the company behind Pindot.",
        description: [
          "PressItNow Co. needed a home on the web that sells its products as well as it explains them. I designed and built the site from scratch: the visual direction, the page structure, and a UI/UX flow that walks a visitor from the brand story to the services and on to downloading the app.",
          "Every page was built to market: clear calls to action, fast loads, and analytics wired in from day one, so the team can see where visitors come from and what turns them into users.",
        ],
        highlights: [
          "Full visual design and UI/UX flow, from the landing hero to the contact page.",
          "Conversion-first layout that leads visitors toward the app download.",
          "Analytics set up to track traffic, engagement and campaign results.",
          "Next.js frontend on Vercel, with a Spring Boot API hosted on Railway.",
        ],
        stack: WEB_STACK,
        links: [{ label: "Visit website", href: "https://pressitnow.co" }],
        device: "web",
        images: [
          web("/assets/p1.webp", "PressItNow Co. homepage hero introducing the Pindot app", 1902, 949),
          web("/assets/p2.webp", "PressItNow Co. page on Pindot's price transparency", 1902, 945),
          web("/assets/p3.webp", "PressItNow Co. page showing Pindot's features: Pasakay, Padala, Pitaka and Pabili", 1902, 946),
          web("/assets/p4.webp", "PressItNow Co. page with Why Choose Us and photos of Pindot in action", 1901, 944),
        ],
      },
      {
        slug: "borneo-petroleum",
        name: "Borneo Petroleum",
        kind: "Energy company website",
        year: "2026",
        role: "Design & Development",
        timeline: "May 2026",
        platform: "Web",
        summary:
          "The promotional website for Borneo Petroleum Energy Holdings, a bulk diesel supplier across Southeast Asia.",
        description: [
          "Borneo Petroleum Energy Holdings trades and supplies bulk diesel across Southeast Asia. The website had to feel as solid as the business: a dark, editorial look with warm gold accents, serif headlines, and imagery of vessels, storage tanks and the supply chain behind every delivery.",
          "The site covers who they are, what they supply, how fuel moves from source to client, and a direct line for quote requests, so buyers can understand the offer and reach out in a few clicks.",
        ],
        highlights: [
          "Home, About, Products & Services, Supply Chain and Contact pages.",
          "Product pages for Diesel Euro 5M and the 30,000 MT storage facility.",
          "Supply chain story told step by step, from suppliers and vessels to customs and depots.",
          "Quote and contact requests delivered straight to the team.",
        ],
        stack: WEB_STACK,
        links: [{ label: "Visit website", href: "https://borneopetroleum.com" }],
        device: "web",
        images: [
          web("/assets/bp1.webp", "Borneo Petroleum homepage hero: Powering Southeast Asia's Energy Needs", 2880, 1800),
          web("/assets/bp2.webp", "Borneo Petroleum section listing why clients choose them", 2880, 1800),
          web("/assets/bp3.webp", "Borneo Petroleum products page featuring Diesel Euro 5M", 2880, 1800),
          web("/assets/bp4.webp", "Borneo Petroleum supply chain page: From Source to Delivery", 2880, 1800),
        ],
      },
    ],
  },
  {
    id: "freelance",
    letter: "B",
    title: "Freelance & Personal",
    note: "Independent builds",
    projects: [
      {
        slug: "coursefinder",
        name: "CourseFinder",
        kind: "Career guidance system",
        year: "2025",
        role: "Full-stack Developer · Capstone",
        timeline: "February — October 2025",
        platform: "Web",
        summary:
          "A career guidance system that helps undecided students find the course and career that fit them.",
        description: [
          "CourseFinder is a web-based career guidance system that helps undecided students identify suitable academic and career paths based on their personality, interests, and strengths.",
          "Using structured assessments like RIASEC and Jungian-based evaluations, it provides personalized recommendations, including suggested courses, career options, and key strengths, helping students make informed decisions about their future.",
        ],
        highlights: [
          "Raised students' confidence in their course choice from 18% to 74%, and cut indecisiveness from 70% to 26%, in the implementation assessment.",
          "RIASEC and Jungian-based personality assessments.",
          "Personalized results with suggested courses, career options and key strengths.",
          "Student accounts, plus a resources section explaining how the test works.",
          "Spring Boot API with a PostgreSQL database behind a Next.js frontend.",
        ],
        stack: ["Next.js", "Spring Boot", "PostgreSQL"],
        links: [
          { label: "Visit website", href: "https://coursefinder-sti.vercel.app" },
          { label: "Repository", href: "https://github.com/fxrncz/coursefinder-frontend" },
        ],
        device: "web",
        images: [
          web("/assets/cf1.webp", "CourseFinder homepage", 1903, 946),
          web("/assets/cf2.webp", "CourseFinder personality test based on Holland Code and Jungian typology", 1902, 946),
          web("/assets/cf3.webp", "CourseFinder resources page explaining the frameworks behind the test", 1901, 942),
          web("/assets/cf4.webp", "CourseFinder Meet the Team page", 1903, 947),
        ],
      },
      {
        slug: "vapecentral",
        name: "VapeCentral",
        kind: "E-commerce store",
        year: "2025",
        role: "Full-stack Developer · Contract",
        timeline: "October — November 2025",
        platform: "Web",
        summary:
          "An online store for a Philippine vape shop, with inventory, point of sale and manual payments built in.",
        description: [
          "VapeCentral takes a Philippine vape shop online. Customers browse the catalog, check product details and place orders from the store's website, while the shop runs its whole operation from the same system.",
          "Behind the storefront sits the tooling a small shop actually needs: inventory that stays in sync with sales, a point of sale for walk-in customers, and manual payment confirmation that fits how local buyers pay.",
        ],
        highlights: [
          "Storefront with product browsing, details, wishlist and cart.",
          "Inventory management that updates with every sale.",
          "Point of sale for in-store purchases.",
          "Manual payment flow with confirmation by the shop.",
        ],
        stack: WEB_STACK,
        links: [
          { label: "Visit website", href: "https://vape-central.vercel.app/" },
          { label: "Repository", href: "https://github.com/fxrncz/vpc-frontend" },
        ],
        device: "web",
        images: [
          web("/assets/vp1.webp", "VapeCentral storefront hero featuring a box mod", 1902, 942),
          web("/assets/vp2.webp", "VapeCentral brand showcase and store information", 1903, 945),
          web("/assets/vp3.webp", "VapeCentral shopping cart sign-up prompt", 1903, 940),
        ],
      },
      {
        slug: "ffc-dental",
        name: "FFC Dental Clinic",
        kind: "Clinic booking system",
        year: "2025",
        role: "Full-stack Developer · Contract",
        timeline: "June — November 2025",
        platform: "Web",
        summary:
          "A reservation system where patients book clinic visits, with separate views for admins, doctors and patients.",
        description: [
          "FFC Dental Clinic moved its appointments online. Patients pick a service and a schedule and book their visit in a few steps, instead of calling or walking in to queue.",
          "Each role gets its own view: admins approve bookings and manage the queue, doctors see their schedule and patients for the day, and patients track their appointments from booking to visit.",
        ],
        highlights: [
          "Step-by-step booking: pick a service, new or existing patient, privacy consent, then a schedule.",
          "Admin view for approving appointments and managing the queue.",
          "Doctor view with the day's schedule and patient list.",
          "Patient view for tracking appointment status.",
        ],
        stack: WEB_STACK,
        links: [
          { label: "Visit website", href: "https://ffc-appointment.vercel.app/" },
          { label: "Repository", href: "https://github.com/fxrncz/patient_frontend" },
        ],
        device: "web",
        images: [
          web("/assets/ffc1.webp", "FFC Dental Clinic homepage: Professional Dental Care Made Simple", 1902, 946),
          web("/assets/ffc2.webp", "FFC Dental Clinic booking step for choosing a dental service", 1902, 948),
          web("/assets/ffc3.webp", "FFC Dental Clinic booking step for patient type and privacy consent", 1902, 949),
        ],
      },
    ],
  },
];

export const ALL_PROJECTS: Project[] = PROJECT_GROUPS.flatMap((g) => g.projects);

export const groupOf = (slug: string) =>
  PROJECT_GROUPS.find((g) => g.projects.some((p) => p.slug === slug))!;

export const pad2 = (n: number) => String(n).padStart(2, "0");
