import { parseOpportunityInput } from "../../_shared/sca/core/opportunity.ts";
import { listScaDossiers } from "../server/dossierRepo.ts";
import { answerOpportunity } from "../server/findOpportunity.ts";
import { adminOf, aiFail, clientOf, fail, type AppContext } from "./http.ts";

export function registerOpportunityRoutes(api: { post: Function }) {
  api.post("/opportunity", async (c: AppContext) => {
    let input: ReturnType<typeof parseOpportunityInput>;
    try {
      input = parseOpportunityInput(await c.req.json());
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      const dossiers = await listScaDossiers(clientOf(c), c.get("userId"));
      return c.json(await answerOpportunity(admin, c.get("userId"), dossiers, input.query, input.history));
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
