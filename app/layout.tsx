import { ClerkProvider } from "@clerk/nextjs";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
const sans = Geist({ subsets: ["latin"], variable: "--geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--mono" });
export const metadata = {
  title: "Aashray • Bridging Crisis and Care",
  description:
    "Report emergencies in Hindi or English and track updates from a review team.",
};
export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={sans.variable + " " + mono.variable}>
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
