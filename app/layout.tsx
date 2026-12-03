import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hay Delivery Request | Farmers Direct Hay and Feed",
  description:
    "Request hay delivery and see your delivery fee, or what your order needs to qualify.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
