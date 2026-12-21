// A shop deletes its own account, for good, from Paramètres. The connection to Supabase is in delete-account/index.ts.
// The account always comes from the session, never from the request body.
export type Account = { id: string; email: string; app_metadata: Record<string, unknown> };
export type Deps = {
  user: Account | null;
  body: Record<string, unknown>;
  isAdmin: () => Promise<boolean>;
  checkPassword: (email: string, password: string) => Promise<"ok" | "wrong" | "busy">;
  ownsShop: (id: string) => Promise<boolean>;
  ownsOtherBusiness: (id: string) => Promise<boolean>; // an SB Localy page opened with the same login
  disconnectGoogle: () => Promise<unknown>;
  list: (bucket: string, folder: string, offset: number) => Promise<{ name: string; id: string | null }[]>;
  remove: (bucket: string, paths: string[]) => Promise<void>;
  deleteUser: (id: string) => Promise<void>; // the database deletes the shop and everything linked to it (on delete cascade)
  confirm: (email: string) => Promise<unknown>;
  log: (event: string, detail: string) => void;
};
export class Refused extends Error {
  code: string; status: number;
  constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; }
}

// Files are not in the database cascade. Each shop only has files in the folder named after its id.
export const BUCKETS = ["butcher-media", "client-content", "client-uploads", "loyalty-card-assets", "loyalty-content-media"];
const PAGE = 100;
async function files(d: Deps, bucket: string, folder: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0;; offset += PAGE) {
    const entries = await d.list(bucket, folder, offset);
    for (const e of entries) paths.push(...(e.id ? [`${folder}/${e.name}`] : await files(d, bucket, `${folder}/${e.name}`)));
    if (entries.length < PAGE) return paths;
  }
}

export async function deleteAccount(d: Deps): Promise<{ result: "deleted" | "demo_protected" }> {
  const user = d.user;
  if (!user?.id || !user.email) throw new Refused("unauthorized", 401);
  if (d.body.confirm !== "SUPPRIMER") throw new Refused("confirmation_required");
  if (typeof d.body.password !== "string" || !d.body.password) throw new Refused("wrong_password", 403);
  const check = await d.checkPassword(user.email, d.body.password);
  if (check !== "ok") throw check === "busy" ? new Refused("too_many_attempts", 429) : new Refused("wrong_password", 403);
  if (await d.isAdmin()) throw new Refused("admin_account", 403);
  if (!await d.ownsShop(user.id)) throw new Refused("owner_required", 403);
  if (await d.ownsOtherBusiness(user.id)) throw new Refused("shared_account", 409);
  // The login given to Google Play must keep working for every review. The page says that nothing was deleted.
  if (user.app_metadata?.google_play_review === true) return { result: "demo_protected" };

  // Best effort: the saved Google access is deleted with the shop in any case.
  try { await d.disconnectGoogle(); } catch (e) { d.log("google_not_revoked", e instanceof Error ? e.message : ""); }
  for (const bucket of BUCKETS) {
    const paths = await files(d, bucket, user.id);
    for (let i = 0; i < paths.length; i += PAGE) await d.remove(bucket, paths.slice(i, i + PAGE));
  }
  await d.deleteUser(user.id);
  d.log("account_deleted", user.id);
  try { await d.confirm(user.email); } catch { d.log("confirmation_not_sent", user.id); }
  return { result: "deleted" };
}
