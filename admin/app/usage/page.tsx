"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Usage đã gộp vào Tổng quan — giữ route để bookmark cũ không 404. */
export default function UsageRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, [router]);
  return <p className="muted" style={{ padding: 24 }}>Đang chuyển về Tổng quan…</p>;
}
