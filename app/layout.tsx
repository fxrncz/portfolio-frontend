import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

// Pages without their own metadata (Home) use this; the others override it.
export const metadata: Metadata = {
  title: "Francis Oliver — Full-Stack Developer",
  description:
    "Francis Oliver, a full-stack developer building web and mobile: iOS apps in React Native on Firebase and Google Cloud, Next.js frontends and Spring Boot APIs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${poppins.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
