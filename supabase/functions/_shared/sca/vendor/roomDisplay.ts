/** DM peer lookup. Copied from features/chat/utils/roomDisplay.ts. Room is only the fields this function reads (T1.1). */

export type RoomParticipant = {
  user_id: string;
};

export type Room = {
  type: "dm" | "group" | "task" | "accounting";
  participants?: RoomParticipant[];
};

export function getDmPeerUserId(room: Room, currentUserId: string): string | null {
  if (room.type !== "dm") return null;
  return room.participants?.find((p) => p.user_id !== currentUserId)?.user_id ?? null;
}
