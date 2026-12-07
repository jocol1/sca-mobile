import type { UserAttributes } from "@supabase/supabase-js";
import { toE164Vn } from "../phone";
import { supabase } from "../supabase";
import { scaFetch } from "./http";

export type MyPhone = { phone: string; isPrimary: boolean };

/** Per account, so a new sign-in never reuses the last user's numbers. */
export const myPhonesKey = (userId: string | undefined) => ["sca", "me", "phones", userId ?? ""] as const;

const phonesOf = (body: unknown): MyPhone[] => ((body as { phones?: MyPhone[] }).phones ?? []);

export async function listMyPhones(): Promise<MyPhone[]> {
  return phonesOf(await scaFetch("me/phones"));
}

export async function removeMyPhone(phone: string): Promise<MyPhone[]> {
  return phonesOf(await scaFetch(`me/phones?phone=${encodeURIComponent(phone)}`, { method: "DELETE" }));
}

/** Sends the OTP to a number to add (WhatsApp, like phone sign-in). Returns an error text or null. */
export async function sendMyPhoneCode(raw: string): Promise<string | null> {
  const phone = toE164Vn(raw);
  if (!phone) return "Số điện thoại không hợp lệ.";
  // auth-js passes extra attributes through to PUT /user; GoTrue reads `channel` for the phone change OTP.
  const { error } = await supabase.auth.updateUser({ phone, channel: "whatsapp" } as UserAttributes);
  if (!error) return null;
  if (/already|registered|exists/i.test(error.message)) return "Số này đã thuộc một tài khoản khác.";
  return error.message || "Không gửi được mã.";
}

/** Checks the OTP, then saves the number on the server. */
export async function confirmMyPhone(raw: string, code: string): Promise<MyPhone[]> {
  const phone = toE164Vn(raw);
  if (!phone) throw new Error("Số điện thoại không hợp lệ.");
  const token = code.replace(/\D/g, "");
  if (token.length < 6) throw new Error("Nhập đủ mã 6 số.");
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: "phone_change" });
  if (error) throw new Error(error.message || "Mã không đúng.");
  return phonesOf(await scaFetch("me/phones", { method: "POST", body: JSON.stringify({ phone }) }));
}
