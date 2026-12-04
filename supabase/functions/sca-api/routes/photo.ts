import { signedDossierPhoto } from "../server/setAvatar.ts";
import { clientOf, fail, type AppContext } from "./http.ts";

export function registerPhotoRoutes(api: { get: Function }) {
  api.get("/photo", async (c: AppContext) => {
    try {
      const url = await signedDossierPhoto(clientOf(c), c.get("userId"), c.req.query("id") ?? "");
      if (!url) return c.json({ error: "Chưa có ảnh đại diện." }, 404);
      return c.json({ url });
    } catch (err) {
      return fail(c, err, 500);
    }
  });
}
