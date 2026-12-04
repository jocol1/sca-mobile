import assert from "node:assert/strict";
import { test } from "node:test";
import type { Room } from "../vendor/roomDisplay";
import { peersWithoutRoom, smartDmRooms } from "./smartMessages";

const ME = "11111111-1111-4111-8111-111111111111";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function dm(id: string, peer: string): Room {
  return {
    id,
    name: null,
    type: "dm",
    created_by: ME,
    created_at: "2026-10-21T00:00:00Z",
    last_message_at: null,
    last_message_id: null,
    is_archived: false,
    participants: [
      { user_id: ME, role: "member" },
      { user_id: peer, role: "member" },
    ],
    participant_count: 2,
    my_role: "member",
    last_read_message_id: null,
    last_message: null,
    unread_count: 0,
  };
}

const peers = [
  { dossierId: "d1", name: "Nam", userId: A },
  { dossierId: "d2", name: "Lan", userId: B },
];

test("keeps only DMs with Smart Contact people, drops groups and company DMs", () => {
  const rooms = [
    dm("r1", A),
    dm("r2", C),
    { ...dm("g1", A), type: "group" as const, name: "Nhóm" },
  ];
  assert.deepEqual(
    smartDmRooms(rooms, ME, new Set([A, B])).map((room) => room.id),
    ["r1"],
  );
});

test("lists Smart people who do not have a DM yet", () => {
  assert.deepEqual(
    peersWithoutRoom(peers, [dm("r1", A)], ME).map((peer) => peer.name),
    ["Lan"],
  );
});
