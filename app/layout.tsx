import type { Metadata } from "next";
import { Archivo, Martian_Mono } from "next/font/google";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["wdth"],
});

const martianMono = Martian_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const description = "Andrew Nguyen is a Full Stack Developer working on web development, AI, and IT projects.";

export const metadata: Metadata = {
  title: "Andrew Nguyen · a04.dev",
  description,
  metadataBase: new URL("https://a04.dev"),
  alternates: { canonical: "/" },
  openGraph: {
    title: "a04.dev",
    description,
    url: "https://a04.dev",
    siteName: "Andrew Nguyen Portfolio",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "a04.dev",
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${archivo.variable} ${martianMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
