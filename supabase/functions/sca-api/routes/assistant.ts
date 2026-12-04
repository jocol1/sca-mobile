import { parseAgentInput } from "../../_shared/sca/core/assistantAgent.ts";
import { runScaAgent } from "../server/agent/runAgent.ts";
import { adminOf, aiFail, fail, clientOf, type AppContext } from "./http.ts";

function readOpenProfile(body: unknown): { id: string; name: string } | null {
  const raw = (body as { openProfile?: { id?: unknown; name?: unknown } } | null)?.openProfile;
  const id = typeof raw?.id === "string" ? raw.id.trim().slice(0, 80) : "";
  if (!id) return null;
  return { id, name: typeof raw?.name === "string" ? raw.name.slice(0, 120) : id };
}

export function registerAssistantRoutes(api: { post: Function }) {
  api.post("/assistant", async (c: AppContext) => {
    let input: ReturnType<typeof parseAgentInput>;
    let openProfile: { id: string; name: string } | null;
    try {
      const body = (await c.req.json()) as unknown;
      input = parseAgentInput(body);
      openProfile = readOpenProfile(body);
    } catch (err) {
      return fail(c, err, 400);
    }
    try {
      const admin = adminOf(c);
      if (!admin) return fail(c, new Error("Máy chủ chưa cấu hình được AI."), 503);
      return c.json(await runScaAgent(admin, clientOf(c), c.get("userId"), { ...input, openProfile }));
    } catch (err) {
      return aiFail(c, err);
    }
  });
}
