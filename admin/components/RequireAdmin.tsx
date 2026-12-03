"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Shell } from "./Shell";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, disabled_at")
        .eq("id", sessionData.session.user.id)
        .maybeSingle();
      if (!alive) return;
      if (!profile || profile.role !== "admin" || profile.disabled_at) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="login">
        <div className="muted">Đang kiểm tra quyền admin…</div>
      </div>
    );
  }
  return <Shell>{children}</Shell>;
}
