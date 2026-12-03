/** Normalize VN phone input to E.164 (+84…). Returns null if invalid. */
export function toE164Vn(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "").trim();
  if (!digits) return null;

  let national = digits;
  if (national.startsWith("+84")) national = national.slice(3);
  else if (national.startsWith("84")) national = national.slice(2);
  else if (national.startsWith("0")) national = national.slice(1);
  else if (national.startsWith("+")) return null;

  national = national.replace(/\D/g, "");
  if (!/^([35789]\d{8}|2\d{9})$/.test(national)) return null;
  return `+84${national}`;
}

/** Auth admin / test_otp map key: country code + number, no plus. */
export function e164ToAuthKey(e164: string): string {
  return e164.replace(/^\+/, "");
}
