import assert from "node:assert/strict";
import { test } from "node:test";
import { SCA_EXTRACT_KEYS } from "./fieldGuide";
import { scaExtractPrompt, scaToday } from "./prompt";

const prompt = scaExtractPrompt({ today: "Thứ Năm, 22/10/2026" });

test("extract prompt treats alias as primary identity and does not require both fields", () => {
  assert.match(prompt, /alias[\s\S]*trường 1/);
  assert.match(prompt, /full_name[\s\S]*trường 2/);
  assert.match(prompt, /Không bắt buộc đủ cả hai/);
  assert.match(prompt, /Có alias hoặc full_name là đủ/);
});

test("extract prompt asks the eight power-map questions", () => {
  for (const key of ["approver", "respected", "advisor", "aligned", "introducer", "rival", "trusted", "influences"]) {
    assert.match(prompt, new RegExp(`- ${key} \\[`));
  }
});

test("extract prompt explains every field the AI may fill", () => {
  for (const key of SCA_EXTRACT_KEYS) assert.match(prompt, new RegExp(`- ${key} \\[[^\\]]+\\]: \\S`), key);
  for (const retired of ["commitment", "deadline", "link", "above", "partner"]) {
    assert.doesNotMatch(prompt, new RegExp(`- ${retired} \\[`), retired);
  }
});

test("extract prompt asks to analyse, with today's date for relative days", () => {
  assert.match(prompt, /Hôm nay: Thứ Năm, 22\/10\/2026/);
  assert.match(prompt, /PHÂN TÍCH/);
  assert.match(prompt, /đoạn phân tích/);
  assert.match(prompt, /nên giao tiếp thế nào/);
  assert.match(prompt, /life_event/);
  assert.match(prompt, /Mỗi mốc một phần tử/);
  assert.match(prompt, /hypothesis/);
  assert.match(prompt, /rà lần lượt TỪNG trường/);
});

test("extract prompt carries the open dossier only when there is one", () => {
  assert.doesNotMatch(prompt, /HỒ SƠ HIỆN CÓ/);
  const withExisting = scaExtractPrompt({
    today: "Thứ Năm, 22/10/2026",
    existing: [
      { key: "alias", value: "anh Hùng", kind: "fact" },
      { key: "decision_style", value: "Cần số liệu", kind: "hypothesis" },
    ],
  });
  assert.match(withExisting, /HỒ SƠ HIỆN CÓ/);
  assert.match(withExisting, /- alias: anh Hùng/);
  assert.match(withExisting, /- decision_style \(suy đoán\): Cần số liệu/);
  assert.match(withExisting, /Chỉ trả về điều MỚI/);
});

test("extract prompt lists people already in Smart Contact", () => {
  const withPeople = scaExtractPrompt({
    today: "Thứ Năm, 22/10/2026",
    knownPeople: ["Nguyễn Văn Phú (alias: A Phú)"],
  });
  assert.match(withPeople, /NGƯỜI ĐÃ CÓ/);
  assert.match(withPeople, /Nguyễn Văn Phú \(alias: A Phú\)/);
  assert.doesNotMatch(prompt, /NGƯỜI ĐÃ CÓ/);
});

test("scaToday uses Vietnam time and names the weekday", () => {
  // 18:30 UTC on Wed 21/10 is already Thu 22/10 in Vietnam.
  assert.equal(scaToday(new Date("2026-10-21T18:30:00Z")), "Thứ Năm, 22/10/2026");
});
