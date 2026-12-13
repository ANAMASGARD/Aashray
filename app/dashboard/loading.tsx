import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <main className="wrap py-16 stack">
      <Skeleton className="h-9 w-52" />
      <Skeleton className="h-80 w-full" />
    </main>
  );
}
