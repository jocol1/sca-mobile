export class ScaHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ScaHttpError";
    this.status = status;
  }
}

/** Map a sca-api response to the error the screens show. */
export function scaErrorFromStatus(status: number, body: { error?: unknown } | null): ScaHttpError {
  const server = typeof body?.error === "string" && body.error.trim() ? body.error : "";
  if (status === 401) return new ScaHttpError(server || "Phiên đăng nhập hết hạn. Đăng nhập lại rồi thử lại.", 401);
  if (status === 403) return new ScaHttpError(server || "profile_blocked", 403);
  if (status === 503) return new ScaHttpError(server || "AI chưa cấu hình", 503);
  return new ScaHttpError(server || "Lỗi máy chủ", status);
}
