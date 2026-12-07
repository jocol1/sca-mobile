import assert from "node:assert/strict";
import { test } from "node:test";
import type { Room } from "../vendor/roomDisplay";
import type { ScaDossier } from "../types";
import { emailsOfDossier, peerContactsFromDossiers, phonesOfDossier, peersFromContactMatches, peersWithoutRoom, smartDmRooms } from "./smartMessages";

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

function person(id: string, name: string, fields: Record<string, string>): ScaDossier {
  return {
    id,
    displayName: name,
    sourceText: "",
    createdAt: "2026-12-07T00:00:00Z",
    fields: Object.entries(fields).map(([key, value]) => ({ key, value, kind: "fact", excerpt: "" })) as ScaDossier["fields"],
  };
}

test("reads emails written in any field, lowercased", () => {
  const d = person("d1", "Nam", { personal_note: "Email: Nam.Tran@ABC.vn, gọi sau 5h", full_name: "Nam" });
  assert.deepEqual(emailsOfDossier(d), ["nam.tran@abc.vn"]);
});

test("a saved person is a chat peer when phone or email matches an account", () => {
  const rows = peerContactsFromDossiers([
    person("d1", "Nam", { full_name: "Nam", phone: "+84 901 234 567" }),
    person("d2", "Lan", { full_name: "Lan", personal_note: "Email: lan@x.vn" }),
    person("d3", "Hà", { full_name: "Hà", phone: "0988000111" }),
    person("d4", "Không liên lạc", { full_name: "Không liên lạc" }),
  ]);
  assert.equal(rows.length, 3);
  const peers = peersFromContactMatches(rows, new Map([["0901234567", A]]), new Map([["lan@x.vn", B]]));
  assert.deepEqual(peers.map((peer) => [peer.dossierId, peer.userId]), [["d1", A], ["d2", B]]);
});

test("one peer per account even if two saved people point to it", () => {
  const rows = peerContactsFromDossiers([
    person("d1", "Nam", { full_name: "Nam", phone: "0901234567" }),
    person("d2", "Nam (công ty)", { full_name: "Nam", personal_note: "Email: nam@abc.vn" }),
  ]);
  const peers = peersFromContactMatches(rows, new Map([["0901234567", A]]), new Map([["nam@abc.vn", A]]));
  assert.equal(peers.length, 1);
});

test("reads every number in phone fields, however they are separated", () => {
  const d: ScaDossier = {
    ...person("d1", "Nam", { full_name: "Nam", phone: "0901 234 567, +84 912.345.678 / 0283 999 8888" }),
  };
  d.fields.push({ key: "phone", value: "0977111222 hoặc 0966333444", kind: "fact", excerpt: "" } as ScaDossier["fields"][number]);
  assert.deepEqual(phonesOfDossier(d), ["0901234567", "0912345678", "02839998888", "0977111222", "0966333444"]);
});

test("splits numbers written back to back with only spaces", () => {
  const d = person("d1", "Nam", { phone: "0901 234 567 0912 345 678" });
  assert.deepEqual(phonesOfDossier(d), ["0901234567", "0912345678"]);
});

test("a person with several numbers matches the account on any of them", () => {
  const rows = peerContactsFromDossiers([person("d1", "Nam", { full_name: "Nam", phone: "0901234567; 0912345678" })]);
  const peers = peersFromContactMatches(rows, new Map([["0912345678", A]]), new Map());
  assert.deepEqual(peers.map((peer) => peer.userId), [A]);
});
