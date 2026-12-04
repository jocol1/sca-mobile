import assert from "node:assert/strict";
import { test } from "node:test";
import { chatToNote } from "./chatTranscript";

test("chat becomes a readable note with suggested people and reasons", () => {
  const phu = {
    id: "1",
    displayName: "A Phú",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [
      { key: "full_name" as const, value: "Nguyễn Văn Phú", kind: "fact" as const, excerpt: "" },
      { key: "title" as const, value: "TGĐ", kind: "fact" as const, excerpt: "" },
    ],
  };
  const note = chatToNote(
    [
      { role: "user", text: "ai làm đất công nghiệp?" },
      { role: "assistant", text: "Có 1 người phù hợp.", people: [phu], reasons: { "1": "Mảng đất công nghiệp" } },
      { role: "assistant", text: "Lỗi mạng", error: true },
      { role: "assistant", text: "Nguồn liên hệ: 1 người", sources: [{ source: "external", source_ref: "x", full_name: "Trần Dũng", nickname: null, job_title: null, company: "A8", city: null }] },
    ],
    new Date(2026, 9, 22, 9, 5),
  );
  assert.equal(note.title, "Trợ lý SCA – 22/10/2026 09:05");
  assert.equal(
    note.content,
    [
      "Bạn: ai làm đất công nghiệp?",
      "",
      "Trợ lý: Có 1 người phù hợp.",
      "  • Nguyễn Văn Phú (TGĐ) – Mảng đất công nghiệp",
      "",
      "Trợ lý: Nguồn liên hệ: 1 người",
      "  • Trần Dũng (A8) [Nguồn liên hệ]",
    ].join("\n"),
  );
});

test("chat still becomes a note when people cards are incomplete", () => {
  const note = chatToNote(
    [
      { role: "user", text: "ai phù hợp?" },
      {
        role: "assistant",
        text: "Gợi ý này.",
        people: [{ id: "2", displayName: "Chị Lan", sourceText: "", createdAt: "", fields: undefined as never }],
        sources: [{ source: "external", source_ref: "y", full_name: "", nickname: "Bình", job_title: null, company: null, city: null }],
      },
      { role: "assistant", text: "   ", people: [] },
    ],
    new Date(2026, 9, 22, 9, 5),
  );
  assert.equal(note.title, "Trợ lý SCA – 22/10/2026 09:05");
  assert.equal(
    note.content,
    ["Bạn: ai phù hợp?", "", "Trợ lý: Gợi ý này.", "  • Chị Lan", "  • Bình [Nguồn liên hệ]"].join("\n"),
  );
});
