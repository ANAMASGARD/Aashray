import { Suspense } from "react";
import { redirect, notFound } from "next/navigation";
import { actor } from "@/server/access";
import { Fault } from "@/server/config";
import { Dashboard } from "@/components/dashboard";
import Loading from "../loading";
import { z } from "zod";
export default function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <Secure params={params} />
    </Suspense>
  );
}
async function Secure({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const [mode, page = "", id] = path;
  const user = await actor().catch((e) => {
    if (e instanceof Fault && e.status === 401)
      redirect(
        "/sign-in?redirect_url=" +
          encodeURIComponent("/dashboard/" + path.join("/")),
      );
    if (e instanceof Fault && e.status === 403) notFound();
    throw e;
  });
  if (!mode) redirect("/dashboard/" + (user.admin ? "admin" : "reporter"));
  const routes = {
    admin: [
      "overview",
      "",
      "incidents",
      "map",
      "notifications",
      "resources",
      "integrations",
      "agents",
    ],
    reporter: [
      "",
      "report",
      "voice",
      "incidents",
      "resources",
      "notifications",
    ],
    settings: [""],
  };
  if (mode === "admin" && !user.admin) notFound();
  if (
    !Object.hasOwn(routes, mode) ||
    !routes[mode as keyof typeof routes].includes(page) ||
    path.length > 3 ||
    (id && (page !== "incidents" || !z.uuid().safeParse(id).success))
  )
    notFound();
  return (
    <Dashboard
      key={user.id}
      admin={user.admin}
      user={user.id}
      mode={mode}
      page={page}
      id={id}
    />
  );
}
