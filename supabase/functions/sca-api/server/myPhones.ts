import type { SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { authPhoneOf, MY_PHONES_MAX, phoneJustVerified } from "../../_shared/sca/core/myPhones.ts";
import { chatPhoneOf } from "../../_shared/sca/core/person.ts";

export type MyPhone = { phone: string; isPrimary: boolean };
type Row = { phone: string; is_primary: boolean };

export class MyPhoneError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409) {
    super(message);
    this.name = "MyPhoneError";
  }
}

async function rowsOf(admin: SupabaseClient, userId: string): Promise<Row[]> {
  const { data, error } = await admin
    .from("sca_user_phones")
    .select("phone, is_primary")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Row[];
}

const view = (rows: Row[]): MyPhone[] => rows.map((row) => ({ phone: row.phone, isPrimary: row.is_primary }));

async function authUser(admin: SupabaseClient, userId: string): Promise<User> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) throw new Error("Không đọc được tài khoản.");
  return data.user;
}

/** Verifying another number moves the sign-in phone to it; put the primary back so phone login keeps working. */
async function restoreSignInPhone(admin: SupabaseClient, user: User, primary: string | undefined): Promise<void> {
  if (!primary || (user.phone && chatPhoneOf(user.phone) === primary)) return;
  const phone = authPhoneOf(primary);
  if (!phone) return;
  const { error } = await admin.auth.admin.updateUserById(user.id, { phone, phone_confirm: true });
  if (error) throw new Error(`Đã lưu số nhưng chưa đặt lại được số đăng nhập: ${error.message}`);
}

/** My numbers. A confirmed sign-in phone that is not listed yet (phone sign-up, OTP done but not saved) is added first. */
export async function listMyPhones(admin: SupabaseClient, userId: string): Promise<MyPhone[]> {
  let rows = await rowsOf(admin, userId);
  const user = await authUser(admin, userId);
  const own = user.phone && user.phone_confirmed_at ? chatPhoneOf(user.phone) : null;
  if (own && !rows.some((row) => row.phone === own) && rows.length < MY_PHONES_MAX) {
    const primary = rows.find((row) => row.is_primary)?.phone;
    const { error } = await admin.from("sca_user_phones").insert({ phone: own, user_id: userId, is_primary: !primary });
    // A conflict means another account owns the number: leave it out.
    if (!error) {
      await restoreSignInPhone(admin, user, primary);
      rows = await rowsOf(admin, userId);
    }
  }
  return view(rows);
}

/** Saves a number the user just confirmed with the OTP sent to it. */
export async function addMyPhone(admin: SupabaseClient, userId: string, raw: string): Promise<MyPhone[]> {
  const phone = chatPhoneOf(raw);
  if (!phone) throw new MyPhoneError("Số điện thoại không hợp lệ.", 400);
  const rows = await rowsOf(admin, userId);
  if (rows.some((row) => row.phone === phone)) return view(rows);
  if (rows.length >= MY_PHONES_MAX) throw new MyPhoneError(`Mỗi tài khoản lưu tối đa ${MY_PHONES_MAX} số.`, 400);
  const user = await authUser(admin, userId);
  if (!phoneJustVerified(user, phone, new Date())) {
    throw new MyPhoneError("Số này chưa được xác nhận bằng mã OTP. Gửi mã và nhập lại.", 400);
  }
  const primary = rows.find((row) => row.is_primary)?.phone;
  const { error } = await admin.from("sca_user_phones").insert({ phone, user_id: userId, is_primary: !primary });
  if (error) {
    await restoreSignInPhone(admin, user, primary);
    if ((error as { code?: string }).code === "23505") throw new MyPhoneError("Số này đã thuộc một tài khoản khác.", 409);
    throw error;
  }
  await restoreSignInPhone(admin, user, primary);
  return view(await rowsOf(admin, userId));
}

/** Removes one of my numbers; the last one stays. Removing the primary makes the oldest other number primary. */
export async function removeMyPhone(admin: SupabaseClient, userId: string, raw: string): Promise<MyPhone[]> {
  const phone = chatPhoneOf(raw);
  const rows = await rowsOf(admin, userId);
  const target = rows.find((row) => row.phone === phone);
  if (!phone || !target) throw new MyPhoneError("Không tìm thấy số này.", 404);
  if (rows.length === 1) throw new MyPhoneError("Phải giữ ít nhất một số điện thoại.", 400);
  const { error } = await admin.from("sca_user_phones").delete().eq("user_id", userId).eq("phone", phone);
  if (error) throw error;
  if (target.is_primary) {
    const next = rows.find((row) => row.phone !== phone)!;
    const { error: upErr } = await admin
      .from("sca_user_phones")
      .update({ is_primary: true })
      .eq("user_id", userId)
      .eq("phone", next.phone);
    if (upErr) throw upErr;
    await restoreSignInPhone(admin, await authUser(admin, userId), next.phone);
  }
  return view(await rowsOf(admin, userId));
}
