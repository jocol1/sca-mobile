import { chatPhoneOf } from "./person.ts";

/** Most numbers one account may list. */
export const MY_PHONES_MAX = 5;

/** How long after the OTP the server still accepts a number as just verified. */
export const MY_PHONE_VERIFY_WINDOW_MS = 15 * 60_000;

/** Local number (0…) → E.164 for Supabase Auth; other numbers get a plus. */
export function authPhoneOf(phone: string): string | null {
  const local = chatPhoneOf(phone);
  if (!local) return null;
  return local.startsWith("0") ? `+84${local.slice(1)}` : `+${local}`;
}

/**
 * True when the account's sign-in phone is this number and was confirmed by OTP moments ago.
 * Only an OTP sent to the number can put it there, so this proves the user owns it.
 */
export function phoneJustVerified(
  user: { phone?: string | null; phone_confirmed_at?: string | null },
  phone: string,
  now: Date,
): boolean {
  const own = user.phone ? chatPhoneOf(user.phone) : null;
  const wanted = chatPhoneOf(phone);
  if (!own || !wanted || own !== wanted || !user.phone_confirmed_at) return false;
  const age = now.getTime() - new Date(user.phone_confirmed_at).getTime();
  return age >= -60_000 && age <= MY_PHONE_VERIFY_WINDOW_MS;
}
