import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
// Package exports hide this file; Metro still resolves the built module.
// @ts-expect-error expo-auth-session/build/QueryParams is not in the exports map
import * as QueryParams from "expo-auth-session/build/QueryParams";
import * as WebBrowser from "expo-web-browser";
import { mapOAuthError, OAUTH_REDIRECT } from "./oauth";
import { cancelReminders } from "./reminders";
import { toE164Vn } from "./phone";
import { supabase } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

function loginEmail(user: string): string {
  const raw = user.trim();
  return raw.includes("@") ? raw : `${raw.toLowerCase()}@smartcontact.app`;
}

export async function sessionFromUrl(url: string): Promise<string | null> {
  const { params, errorCode } = QueryParams.getQueryParams(url);
  if (errorCode) return mapOAuthError(String(errorCode));
  if (params.error) return mapOAuthError(String(params.error_description || params.error));
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(String(params.code));
    if (error) return mapOAuthError(error.message);
    return null;
  }
  const access_token = params.access_token;
  const refresh_token = params.refresh_token;
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: String(access_token),
      refresh_token: String(refresh_token),
    });
    if (error) return mapOAuthError(error.message);
    return null;
  }
  return "Không nhận được phiên đăng nhập.";
}

export async function sessionFromOAuthCode(code: string): Promise<string | null> {
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return mapOAuthError(error.message);
  return null;
}

type AuthValue = {
  session: Session | null;
  ready: boolean;
  signIn: (user: string, password: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<string | null>;
  requestPhoneOtp: (phone: string) => Promise<string | null>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const handle = ({ url }: { url: string }) => {
      if (!url.includes("auth/callback") && !url.includes("access_token") && !url.includes("code=")) return;
      void sessionFromUrl(url);
    };
    const sub = Linking.addEventListener("url", handle);
    void Linking.getInitialURL().then((url) => {
      if (url) handle({ url });
    });
    return () => sub.remove();
  }, []);

  const actions = useMemo<Omit<AuthValue, "session" | "ready">>(
    () => ({
      signIn: async (user, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(user), password });
        if (error) return "Sai tài khoản hoặc mật khẩu.";
        return null;
      },
      signInWithGoogle: async () => {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: OAUTH_REDIRECT,
            skipBrowserRedirect: true,
            queryParams: { prompt: "select_account" },
          },
        });
        if (error || !data.url) return mapOAuthError(error?.message) || "Không mở được Google.";
        const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT);
        if (result.type !== "success" || !("url" in result) || !result.url) {
          return result.type === "cancel" || result.type === "dismiss" ? null : "Đăng nhập Google bị hủy.";
        }
        return sessionFromUrl(result.url);
      },
      requestPhoneOtp: async (phone) => {
        const e164 = toE164Vn(phone);
        if (!e164) return "Số điện thoại không hợp lệ.";
        const { error } = await supabase.auth.signInWithOtp({
          phone: e164,
          options: { channel: "whatsapp" },
        });
        if (error) {
          const raw = error.message || "";
          if (/sms provider|twilio|messagebird|vonage|whatsapp/i.test(raw)) {
            return "Chưa cấu hình WhatsApp OTP (Twilio).";
          }
          return raw || "Không gửi được OTP WhatsApp.";
        }
        return null;
      },
      verifyPhoneOtp: async (phone, token) => {
        const e164 = toE164Vn(phone);
        if (!e164) return "Số điện thoại không hợp lệ.";
        const code = token.replace(/\D/g, "");
        if (code.length < 6) return "Nhập đủ mã OTP.";
        const { error } = await supabase.auth.verifyOtp({ phone: e164, token: code, type: "sms" });
        if (error) return error.message || "Mã OTP không đúng.";
        return null;
      },
      signOut: async () => {
        await supabase.auth.signOut();
        setSession(null);
        await cancelReminders();
      },
    }),
    [],
  );

  const value = useMemo<AuthValue>(() => ({ session, ready, ...actions }), [session, ready, actions]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth");
  return value;
}
