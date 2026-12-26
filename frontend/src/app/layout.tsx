import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { AuthModal } from "@/components/modals/AuthModal";
import { ProfileModal } from "@/components/modals/ProfileModal";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });

export const metadata: Metadata = {
  title: "GapPulse — Find the problem. Validate the gap. Connect the solution.",
  description:
    "AI-powered real-time problem discovery and market gap intelligence platform powered by You.com APIs.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className="gappulse-bg font-sans antialiased">
        <AppProvider>
          {children}
          <AuthModal />
          <ProfileModal />
        </AppProvider>
      </body>
    </html>
  );
}
