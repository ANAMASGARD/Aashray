import "server-only";
import { auth, currentUser } from "@clerk/nextjs/server";
import { sql } from "drizzle-orm";
import { csv, Fault } from "./config";
import { transaction, rows, lock, type Actor } from "./store";
export function requireAdmin(actor: Actor) {
  if (!actor.admin) throw new Fault(403, "Administrator access required.");
}
export async function actor(): Promise<Actor> {
  const { userId: id } = await auth();
  if (!id) throw new Fault(401, "Sign in to continue.");
  const [role] = await rows(
    sql`select role from user_roles where user_id=${id}`,
  );
  const admin = csv("ADMIN_CLERK_USER_IDS").includes(id);
  if (role) return { id, admin: admin || role.role === "admin" };
  const u = await currentUser();
  if (!u || u.id !== id) throw new Fault(401, "Account unavailable.");
  await transaction(async (t) => {
    await lock(t, id);
    if (
      (await rows(sql`select id from deleted_clerk_users where id=${id}`, t))
        .length
    )
      throw new Fault(403, "Account removed.");
    await rows(
      sql`insert into users(id,email,first_name,last_name,username,image_url,created_at,updated_at) values(${id},${u.primaryEmailAddress?.emailAddress ?? null},${u.firstName},${u.lastName},${u.username},${u.imageUrl},${new Date(u.createdAt)},${new Date(u.updatedAt)}) on conflict do nothing`,
      t,
    );
    await rows(
      sql`insert into user_roles(user_id) values(${id}) on conflict do nothing`,
      t,
    );
  });
  return { id, admin };
}
