import { NETWORK_CLEANUP_MAX, type CleanupPerson } from "../../_shared/sca/core/networkCleanup.ts";
import { planNetworkCleanup } from "../server/networkCleanup.ts";
import { adminOf, aiFail, fail, type AppContext } from "./http.ts";

export function registerNetworkCleanupRoutes(api: { post: Function }) {
  api.post("/network-cleanup", async (c: AppContext) => {
    let people: CleanupPerson[];
    try {
      const body = (await c.req.json()) as { people?: unknown };
      people = (Array.isArray(body.people) ? body.people : [])
        .map((item) => (item ?? {}) as Partial<CleanupPerson>)
        .filter((item) => typeof item.id === "string" && /^[NM]\d{1,3}$/.test(item.id) && typeof item.label === "string" && item.label.trim())
        .map((item) => ({
          id: item.id!,
          group: item.group === "network" ? ("network" as const) : ("mentioned" as const),
          label: item.label!.trim().slice(0, 200),
          detail: typeof item.detail === "string" ? item.detail.slice(0, 600) : undefined,
        }))
        .slice(0, NETWORK_CLEANUP_MAX);
    } catch {
      return c.json({ error: "JSON không hợp lệ" }, 400);
    }
    try {
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      return c.json(await planNetworkCleanup(admin, c.get("userId"), people));
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
