import { supabase } from "../supabase";

/** DM chat between app users, on the `rooms` tables (web `features/chat`, DM only). */
export type ChatRoom = {
  id: string;
  peerUserId: string | null;
  lastAt: string | null;
  preview: string;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
};

export const CHAT_ROOMS_KEY = ["sca", "chat", "rooms"] as const;
export const chatMessagesKey = (roomId: string | null) => ["sca", "chat", "messages", roomId] as const;

export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("Chưa đăng nhập.");
  return id;
}

export async function listChatRooms(): Promise<ChatRoom[]> {
  const me = await currentUserId();
  const { data, error } = await supabase
    .from("rooms")
    .select("id, last_message_at, last_message_id, created_at, room_participants(user_id)")
    .eq("type", "dm")
    .eq("is_archived", false)
    .order("last_message_at", { ascending: false, nullsFirst: false });
  if (error) throw new Error("Không tải được tin nhắn.");
  const rows = (data ?? []) as {
    id: string;
    last_message_at: string | null;
    last_message_id: string | null;
    created_at: string;
    room_participants: { user_id: string }[] | null;
  }[];
  // Rooms I left still list me nowhere; RLS already hides them, this keeps the peer lookup honest.
  const mine = rows.filter((row) => (row.room_participants ?? []).some((p) => p.user_id === me));
  const lastIds = mine.map((row) => row.last_message_id).filter((id): id is string => Boolean(id));
  const previews = new Map<string, string>();
  if (lastIds.length) {
    const last = await supabase.from("room_messages").select("id, content, deleted_at").in("id", lastIds);
    for (const msg of (last.data ?? []) as { id: string; content: string; deleted_at: string | null }[]) {
      previews.set(msg.id, msg.deleted_at ? "" : msg.content);
    }
  }
  return mine.map((row) => ({
    id: row.id,
    peerUserId: (row.room_participants ?? []).find((p) => p.user_id !== me)?.user_id ?? null,
    lastAt: row.last_message_at ?? row.created_at,
    preview: row.last_message_id ? previews.get(row.last_message_id) ?? "" : "",
  }));
}

/** Same DM room every time for the same two people (`create_room` keys it by both ids). */
export async function openDm(peerUserId: string): Promise<string> {
  const me = await currentUserId();
  const { data, error } = await supabase.rpc("create_room", {
    p_type: "dm",
    p_name: null,
    p_dm_key: null,
    p_member_ids: [me, peerUserId],
    p_user_id: me,
  });
  if (error || !data) throw new Error("Không mở được hội thoại.");
  return String(data);
}

export async function listChatMessages(roomId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from("room_messages")
    .select("id, sender_id, content, created_at")
    .eq("room_id", roomId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error("Không tải được tin nhắn.");
  return ((data ?? []) as { id: string; sender_id: string; content: string; created_at: string }[]).map((row) => ({
    id: row.id,
    senderId: row.sender_id,
    content: row.content,
    createdAt: row.created_at,
  }));
}

export async function sendChatMessage(roomId: string, text: string): Promise<void> {
  const content = text.trim();
  if (!content) throw new Error("Nhập nội dung tin nhắn.");
  const me = await currentUserId();
  const { error } = await supabase.rpc("send_room_message", {
    p_room_id: roomId,
    p_sender_id: me,
    p_content: content.slice(0, 4000),
    p_type: "text",
    p_metadata: {},
  });
  if (error) throw new Error("Không gửi được tin nhắn.");
}

/** Leave the DM (web `deleteDM`): the other person keeps their copy. */
export async function leaveChatRoom(roomId: string): Promise<void> {
  const me = await currentUserId();
  const { error } = await supabase.from("room_participants").delete().eq("room_id", roomId).eq("user_id", me);
  if (error) throw new Error("Không xóa được hội thoại.");
}

/** Calls `onChange` when a message lands in any room I can read; returns the unsubscribe. */
export function watchChat(onChange: (roomId: string) => void): () => void {
  const channel = supabase
    .channel(`sca-chat-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_messages" }, (payload) => {
      const roomId = (payload.new as { room_id?: string } | null)?.room_id;
      if (roomId) onChange(roomId);
    })
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}
