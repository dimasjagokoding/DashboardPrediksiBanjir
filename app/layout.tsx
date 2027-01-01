import type { Metadata } from "next";
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Dashboard Prediksi Banjir — Surabaya & Sidoarjo",
  description:
    "Pemantauan dan prediksi potensi banjir real-time berbasis curah hujan per jam, elevasi tanah (MDPL), debit sungai GloFAS, dan simulasi pasang surut laut untuk Surabaya & Sidoarjo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${newsreader.variable} ${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F7F2E9] text-[#1E1714] font-sans selection:bg-[#8E1B2C] selection:text-[#F7F2E9]">
        {children}
      </body>
    </html>
  );
}
