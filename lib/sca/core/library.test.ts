import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findLibraryDuplicate, formatLibraryDate, formatLibrarySize, hostOf, matchesLibraryFilter, normalizeLibraryUrl, readLibraryDraft } from "./library";
import { htmlToPlain, isPublicHttpUrl, libraryForPrompt, parseDuckDuckGoHtml, parseLibrarySummary } from "./librarySummary";

describe("library", () => {
  it("reads a link draft and rejects a missing http url", () => {
    const item = readLibraryDraft({ kind: "link", title: " TriLaw ", url: "https://trilaw.vn/about" });
    assert.equal(item.title, "TriLaw");
    assert.equal(hostOf(item.url ?? ""), "trilaw.vn");
    assert.throws(() => readLibraryDraft({ kind: "article", title: "A", url: "trilaw.vn" }));
  });

  it("formats date and size the way the list shows them", () => {
    assert.equal(formatLibraryDate("2026-11-02"), "02/11/2026");
    assert.equal(formatLibrarySize(2.8 * 1024 * 1024), "2.8 MB");
  });

  it("filters by kind and search text", () => {
    const item = {
      id: "1",
      kind: "article" as const,
      title: "TriLaw trên báo",
      url: "https://vnexpress.net/x",
      sourceName: "VnExpress",
      storagePath: null,
      fileName: "",
      mime: "",
      sizeBytes: 0,
      note: "",
      tags: ["press" as const],
      capturedAt: "2026-11-02",
      pinned: false,
      useInAi: false,
      aiSummary: "",
      createdAt: "2026-11-02T00:00:00Z",
    };
    assert.equal(matchesLibraryFilter(item, "vnexpress", ""), true);
    assert.equal(matchesLibraryFilter(item, "", "file"), false);
    assert.equal(libraryForPrompt([item]), "");
    assert.match(libraryForPrompt([{ ...item, useInAi: true, aiSummary: "Luật sư TriLaw" }]), /\[tài liệu liên quan\]/);
    assert.match(libraryForPrompt([item], ["1"]), /TriLaw trên báo/);
  });

  it("treats the same page and the same file as a duplicate", () => {
    assert.equal(normalizeLibraryUrl("https://www.VnExpress.net/x/"), "https://vnexpress.net/x");
    const item = {
      id: "1",
      kind: "article" as const,
      title: "TriLaw trên báo",
      url: "https://vnexpress.net/x",
      sourceName: "VnExpress",
      storagePath: null,
      fileName: "",
      mime: "",
      sizeBytes: 0,
      note: "",
      tags: [] as const,
      capturedAt: "2026-11-02",
      pinned: false,
      useInAi: false,
      aiSummary: "",
      createdAt: "2026-11-02T00:00:00Z",
    };
    assert.equal(findLibraryDuplicate([item], { kind: "article", title: "Khác", url: "https://www.vnexpress.net/x/" })?.id, "1");
    assert.equal(findLibraryDuplicate([item], { kind: "article", title: "Khác", url: "https://other.vn/x" }), undefined);
    const file = { ...item, kind: "file" as const, url: "", fileName: "cv.pdf", sizeBytes: 1200 };
    assert.ok(findLibraryDuplicate([file], { kind: "file", title: "CV", fileName: "CV.pdf", sizeBytes: 1200 }));
    assert.equal(findLibraryDuplicate([file], { kind: "file", title: "CV", fileName: "cv.pdf", sizeBytes: 99 }), undefined);
  });

  it("parses a summary and refuses private urls", () => {
    assert.equal(parseLibrarySummary('{"summary":" Bài về TriLaw "}'), "Bài về TriLaw");
    assert.equal(htmlToPlain("<p>A <b>B</b></p>"), "A B");
    assert.equal(isPublicHttpUrl("https://vnexpress.net/x"), true);
    assert.equal(isPublicHttpUrl("http://127.0.0.1/x"), false);
    assert.equal(isPublicHttpUrl("https://192.168.1.8/x"), false);
    const hits = parseDuckDuckGoHtml(
      '<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fvnexpress.net%2Fx">TriLaw <b>nói</b></a>',
    );
    assert.equal(hits[0]?.url, "https://vnexpress.net/x");
    assert.equal(hits[0]?.title, "TriLaw nói");
  });
});
