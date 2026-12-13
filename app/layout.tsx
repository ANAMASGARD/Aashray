import { ClerkProvider } from "@clerk/nextjs";
import {
  Space_Grotesk,
  Archivo_Black,
  Geist,
  Geist_Mono,
} from "next/font/google";
import "./globals.css";
import "./command.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "./cases.css";
const display = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
  variable: "--display",
});
const space = Space_Grotesk({ subsets: ["latin"], variable: "--space" });
const sans = Geist({ subsets: ["latin"], variable: "--geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--mono" });
export const metadata = {
  title: "Aashray • From fragmented reports to trusted action",
  description:
    "Report emergencies in Hindi or English and track updates from a review team.",
};
export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={
        sans.variable +
        " " +
        mono.variable +
        " " +
        display.variable +
        " " +
        space.variable
      }
    >
      <body>
        {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
          <ClerkProvider
            localization={{
              signIn: {
                start: {
                  title: "Sign in to Aashray",
                  titleCombined: "Continue to Aashray",
                },
              },
            }}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/dashboard"
            signUpFallbackRedirectUrl="/dashboard"
          >
            {children}
          </ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
