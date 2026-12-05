import { Hono } from "https://esm.sh/hono@4.6.15";
import type { ContentfulStatusCode } from "https://esm.sh/hono@4.6.15/utils/http-status";
import { cors } from "https://esm.sh/hono@4.6.15/cors";
import { statusForAiError } from "../_shared/ai.ts";
import { googleBounceTarget } from "./googleBounce.ts";

export const SCA_UNAUTH_JSON = { error: "Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại." };

export type ScaAuthContext = {
  user: { id: string };
  supabase: unknown;
  admin: unknown;
};

export class ScaBlockedError extends Error {
  constructor() {
    super("profile_blocked");
    this.name = "ScaBlockedError";
  }
}

export class ScaAccountCheckError extends Error {
  constructor() {
    super("Không xác minh được trạng thái tài khoản. Vui lòng thử lại.");
    this.name = "ScaAccountCheckError";
  }
}

export function scaErrorMessage(err: unknown): string {
  if (err instanceof ScaBlockedError) return "profile_blocked";
  if (err instanceof Error && err.message.trim()) return err.message;
  return "Lỗi máy chủ";
}

export function scaHttpStatus(err: unknown): ContentfulStatusCode {
  if (err instanceof ScaBlockedError) return 403;
  if (err instanceof ScaAccountCheckError) return 503;
  const status = statusForAiError(err);
  if (status === 429) return 429;
  if (status === 502) return 502;
  if (status === 503) return 503;
  return 500;
}

export function rewriteScaRequest(req: Request): Request {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/functions/v1/")) return req;
  url.pathname = url.pathname.slice("/functions/v1".length) || "/";
  return new Request(url, req);
}

type Variables = { userId: string; supabase: unknown; admin: unknown };

export function createScaApp(
  authenticate: (authorization: string | undefined) => Promise<ScaAuthContext | null>,
  register?: (api: Hono<{ Variables: Variables }>) => void,
): Hono<{ Variables: Variables }> {
  const api = new Hono<{ Variables: Variables }>().basePath("/sca-api");
  api.use(
    "*",
    cors({
      origin: "*",
      allowHeaders: ["authorization", "x-client-info", "apikey", "content-type"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );
  // Public: Google redirects the browser here without a session (registered before auth on purpose).
  api.get("/sai/integrations/google/callback", (c) => {
    const target = googleBounceTarget(c.req.url);
    if (!target) return c.text("Kết nối Google xong. Quay lại ứng dụng Smart Contact.", 400);
    return c.redirect(target, 302);
  });
  api.use("*", async (c, next) => {
    try {
      const auth = await authenticate(c.req.header("Authorization"));
      if (!auth) return c.json(SCA_UNAUTH_JSON, 401);
      c.set("userId", auth.user.id);
      c.set("supabase", auth.supabase);
      c.set("admin", auth.admin);
      await next();
    } catch (err) {
      return c.json({ error: scaErrorMessage(err) }, scaHttpStatus(err));
    }
  });
  register?.(api);
  api.notFound((c) => c.json({ error: "Không tìm thấy." }, 404));
  api.onError((err, c) => c.json({ error: scaErrorMessage(err) }, scaHttpStatus(err)));
  return api;
}
