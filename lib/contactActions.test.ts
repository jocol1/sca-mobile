import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mailHref, shareDossierText, smsHref, telHref, waHref, zaloHref } from "./contactActions";
import { nextBirthday, parseViDate, reminderDrafts } from "./reminderDates";
import type { ScaDossier } from "./types";

describe("contact hrefs", () => {
  it("opens call, sms, zalo and whatsapp from a VN number", () => {
    assert.equal(telHref("0901 234 567"), "tel:0901234567");
    assert.equal(smsHref("0901 234 567"), "sms:0901234567");
    assert.equal(zaloHref("0901 234 567"), "https://zalo.me/0901234567");
    assert.equal(zaloHref("+84 901.234.567"), "https://zalo.me/84901234567");
    assert.equal(waHref("0901234567"), "https://wa.me/84901234567");
    assert.equal(zaloHref("12"), null);
    assert.equal(telHref(""), null);
  });

  it("opens mail only when the value looks like an address", () => {
    assert.equal(mailHref("an@abc.vn"), "mailto:an@abc.vn");
    assert.equal(mailHref("not-mail"), null);
  });

  it("formats a share card from filled fields", () => {
    const dossier = {
      id: "1",
      displayName: "An",
      sourceText: "",
      createdAt: "",
      fields: [
        { key: "full_name", value: "Nguyễn Văn An", kind: "fact", excerpt: "" },
        { key: "phone", value: "0901234567", kind: "fact", excerpt: "" },
        { key: "email", value: "an@abc.vn", kind: "fact", excerpt: "" },
      ],
    } as ScaDossier;
    const text = shareDossierText(dossier, (key) => key);
    assert.match(text, /full_name: Nguyễn Văn An/);
    assert.match(text, /phone: 0901234567/);
    assert.match(text, /email: an@abc.vn/);
  });
});

describe("reminder dates", () => {
  it("reads dd/mm/yyyy and skips year-only", () => {
    assert.deepEqual(parseViDate("12/03/1978"), { y: 1978, m: 3, d: 12 });
    assert.equal(parseViDate("1989"), null);
    assert.equal(parseViDate("11/2026"), null);
  });

  it("picks the next birthday in the morning", () => {
    const birth = { y: 1978, m: 3, d: 12 };
    const before = nextBirthday(birth, new Date(2026, 2, 1, 9));
    assert.equal(before.getFullYear(), 2026);
    assert.equal(before.getMonth(), 2);
    assert.equal(before.getDate(), 12);
    assert.equal(before.getHours(), 8);
    const after = nextBirthday(birth, new Date(2026, 2, 12, 9));
    assert.equal(after.getFullYear(), 2027);
  });

  it("schedules birthday plus day-of and eve for a future meeting", () => {
    const now = new Date(2026, 11, 2, 10);
    const drafts = reminderDrafts(
      [
        {
          id: "demo-1",
          displayName: "Nguyễn Văn An",
          fields: [
            { key: "full_name", value: "Nguyễn Văn An" },
            { key: "birth_date", value: "12/03/1978" },
            { key: "upcoming", value: "Ngày: 08/12/2026\nCafe vốn bridge" },
            { key: "interaction", value: "Ngày: 12/11/2026\nĐã gặp" },
          ],
        },
      ],
      now,
    );
    assert.ok(drafts.some((row) => row.id === "sca-bday-demo-1" && row.at.getFullYear() === 2027));
    assert.ok(drafts.some((row) => row.id === "sca-day-demo-1-20261208"));
    assert.ok(drafts.some((row) => row.id === "sca-eve-demo-1-20261208"));
    assert.equal(
      drafts.some((row) => row.id.includes("20261112")),
      false,
    );
  });
});
