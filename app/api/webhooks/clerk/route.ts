import type { NextRequest } from "next/server";
import { verifyWebhook } from "@clerk/nextjs/webhooks";
import { and, eq, exists, lt, sql } from "drizzle-orm";

import { deletedUsers, users } from "@/db/schema";

export async function POST(request: NextRequest) {
  if (!process.env.CLERK_WEBHOOK_SIGNING_SECRET) {
    return new Response("Webhook is not configured", { status: 500 });
  }

  let event;
  try {
    event = await verifyWebhook(request);
  } catch {
    return new Response("Invalid webhook signature", { status: 400 });
  }

  if (
    event.type !== "user.created" &&
    event.type !== "user.updated" &&
    event.type !== "user.deleted"
  ) {
    return new Response(null, { status: 204 });
  }

  const { db } = await import("@/db");
  const { id } = event.data;
  if (!id) return new Response("Missing user ID", { status: 400 });

  // Neon executes each batch in one transaction. Serialize events for this ID.
  const lock = db.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`,
  );
  if (event.type === "user.deleted") {
    await db.batch([
      lock,
      db.insert(deletedUsers).values({ id }).onConflictDoNothing(),
      db.delete(users).where(eq(users.id, id)),
    ]);
  } else {
    const user = event.data;
    const profile = {
      email:
        user.email_addresses.find(
          (email) => email.id === user.primary_email_address_id,
        )?.email_address ?? null,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      imageUrl: user.image_url,
      updatedAt: new Date(user.updated_at),
    };

    const deleted = db
      .select()
      .from(deletedUsers)
      .where(eq(deletedUsers.id, id));
    await db.batch([
      lock,
      db
        .insert(users)
        .values({ id, createdAt: new Date(user.created_at), ...profile })
        .onConflictDoUpdate({
          target: users.id,
          set: profile,
          setWhere: lt(users.updatedAt, profile.updatedAt),
        }),
      db.delete(users).where(and(eq(users.id, id), exists(deleted))),
    ]);
  }

  return new Response(null, { status: 204 });
}
