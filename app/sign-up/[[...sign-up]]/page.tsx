import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";
import { Brand } from "@/components/brand";
export default function Page() {
  return (
    <main className="stack items-center py-12">
      <Brand />
      {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
        <Suspense fallback={<p>Loading registration…</p>}>
          <SignUp />
        </Suspense>
      ) : (
        "Configure NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY"
      )}
    </main>
  );
}
