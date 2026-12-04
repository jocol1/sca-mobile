const TZ = "Asia/Ho_Chi_Minh";

/** Calendar date in Vietnam, same as the web `formatDateGMT7`. */
export function formatDateGMT7(date: Date): string {
  return date.toLocaleDateString("vi-VN", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
