import { addMyPhone, listMyPhones, MyPhoneError, removeMyPhone } from "../server/myPhones.ts";
import { adminOf, type AppContext, fail } from "./http.ts";

function failPhone(c: AppContext, err: unknown) {
  return fail(c, err, err instanceof MyPhoneError ? err.status : 500);
}

/** The signed-in user's own phone numbers (verified by OTP). */
export function registerMeRoutes(api: { get: Function; post: Function; delete: Function }) {
  api.get("/me/phones", async (c: AppContext) => {
    try {
      return c.json({ phones: await listMyPhones(adminOf(c), c.get("userId")) });
    } catch (err) {
      return failPhone(c, err);
    }
  });

  api.post("/me/phones", async (c: AppContext) => {
    const body = (await c.req.json().catch(() => ({}))) as { phone?: unknown };
    try {
      return c.json({ phones: await addMyPhone(adminOf(c), c.get("userId"), String(body.phone ?? "")) });
    } catch (err) {
      return failPhone(c, err);
    }
  });

  api.delete("/me/phones", async (c: AppContext) => {
    try {
      return c.json({ phones: await removeMyPhone(adminOf(c), c.get("userId"), c.req.query("phone") ?? "") });
    } catch (err) {
      return failPhone(c, err);
    }
  });
}
