"use client";
import { Button } from "@/components/ui/button";
export default function Failure({ reset }: { reset: () => void }) {
  return (
    <main className="wrap py-16 stack">
      <h2>Workspace unavailable</h2>
      <p>
        Check your connection. For a new installation, check Clerk, DATABASE_URL
        and the latest migrations.
      </p>
      <Button onClick={reset}>Retry</Button>
    </main>
  );
}
