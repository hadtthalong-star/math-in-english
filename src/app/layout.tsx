import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import { LangProvider } from "@/components/lang";
import { getT } from "@/lib/i18n";
import "./globals.css";

const font = Be_Vietnam_Pro({
  variable: "--font-vn",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "Math in English | UK Academy Hạ Long", template: "%s | Math in English" },
  description: "Học Toán bằng tiếng Anh lớp 6–9, Tổ Tự nhiên, UK Academy Hạ Long.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang } = await getT();
  return (
    <html lang={lang} className={`${font.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  );
}
