import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseBraveJson, parseDuckDuckGoHtml, parseSerperJson } from "./librarySummary";
import { groundedToPersonResult, mergePersonResults, networkOf, personAiPrompt, personKnownFacts, personMatch, personQueries, personSocialFillQueries, rankPersonHits, tagWebHits } from "./personWeb";
import { whatsappHref } from "./person";
import { parseGroundedResponse } from "../vendor/geminiSearch";

const person = { name: "Nguyễn Văn Hùng", company: "Công ty Hưng Thịnh", title: "Giám đốc" };

describe("person web search", () => {
  it("narrows web queries by company and title, and looks on each social network", () => {
    const queries = personQueries(person);
    assert.deepEqual(queries.web, ['"Nguyễn Văn Hùng" "Công ty Hưng Thịnh"', '"Nguyễn Văn Hùng" Giám đốc', '"Nguyễn Văn Hùng"']);
    const long = personQueries({ name: "Lê Viễn Đông", company: "Thịnh Nguyên", title: "Giám đốc khối pháp chế; Trưởng ban quản trị rủi ro và tuân thủ", known: [{ label: "Ngành", value: "Pháp lý" }] });
    assert.deepEqual(long.web, ['"Lê Viễn Đông" "Thịnh Nguyên"', '"Lê Viễn Đông" Giám đốc khối pháp chế', '"Lê Viễn Đông" Pháp lý', '"Lê Viễn Đông"']);
    assert.ok(queries.social.some((item) => item.network === "facebook" && item.query === '"Nguyễn Văn Hùng" site:facebook.com'));
    assert.ok(queries.social.some((item) => item.network === "forum" && item.query.includes("diễn đàn")));
    assert.ok(queries.social.some((item) => item.network === "forum" && item.query.includes("inurl:thread")));
    assert.ok(!queries.social.some((item) => item.query.includes("site:tinhte.vn")));
    assert.ok(queries.social.some((item) => item.network === "zalo" && item.query === '"Nguyễn Văn Hùng" site:zalo.me'));
    assert.deepEqual(personQueries({ name: " ", company: "", title: "" }), { web: [], social: [] });
    const fill = personSocialFillQueries(person);
    assert.ok(fill.some((query) => query.includes("site:facebook.com")));
    assert.ok(fill.some((query) => query.includes("diễn đàn")));
    assert.ok(!fill.some((query) => query.includes("site:instagram.com")));
  });

  it("keeps Gemini news and appends social hits that were missing", () => {
    const news = { title: "Ông Nguyễn Văn Hùng", url: "https://dantri.com.vn/a", snippet: "", network: null, match: "strong" as const };
    const fb = { title: "Nguyễn Văn Hùng", url: "https://www.facebook.com/hung", snippet: "", network: "facebook" as const, match: "name" as const };
    const merged = mergePersonResults({ web: [news], social: [] }, { web: [news], social: [fb] });
    assert.deepEqual(merged.web.map((hit) => hit.url), ["https://dantri.com.vn/a"]);
    assert.deepEqual(merged.social.map((hit) => hit.network), ["facebook"]);
  });

  it("knows social hosts, subdomains included", () => {
    assert.equal(networkOf("https://vn.linkedin.com/in/hung"), "linkedin");
    assert.equal(networkOf("https://m.facebook.com/hung"), "facebook");
    assert.equal(networkOf("https://twitter.com/hung"), "x");
    assert.equal(networkOf("https://cafef.vn/hung.chn"), null);
    assert.equal(networkOf("https://tinhte.vn/thread/hung"), "forum");
    assert.equal(networkOf("https://zalo.me/hung"), "zalo");
    assert.equal(networkOf("https://hoiphuhuynh.example.edu.vn/showthread.php?t=12"), "forum");
    assert.equal(networkOf("https://board.example.net/viewtopic.php?p=9"), "forum");
    assert.equal(networkOf("https://diendan-xaydung.vn/t/abc"), "forum");
  });

  it("keeps hits that name the whole person, splits social, strong matches first", () => {
    const result = rankPersonHits(
      [
        { title: "Nguyen Van Hung - Facebook", url: "https://www.facebook.com/hung", snippet: "" },
        { title: "Ông Nguyễn Văn Hùng nói về thị trường", url: "https://a.vn/1", snippet: "" },
        { title: "Nguyễn Văn Hùng, giám đốc Hưng Thịnh", url: "https://b.vn/2", snippet: "" },
        { title: "Giám đốc Nguyễn Văn Hùng của công ty khác", url: "https://d.vn/4", snippet: "" },
        { title: "Nguyễn Văn Hưng ra mắt", url: "https://c.vn/3", snippet: "" },
        { title: "Ông Nguyễn Văn Hùng nói về thị trường", url: "https://a.vn/1?utm=x", snippet: "" },
      ],
      person,
    );
    assert.deepEqual(result.web.map((hit) => [hit.url, hit.match]), [["https://b.vn/2", "strong"], ["https://a.vn/1", "name"], ["https://d.vn/4", "name"]]);
    assert.deepEqual(result.social.map((hit) => hit.network), ["facebook"]);
  });

  it("puts any public thread in the forum bucket, not only a short site list", () => {
    const result = tagWebHits([
      { title: "Hùng", url: "https://hoiphuhuynh.example.edu.vn/showthread.php?t=12", snippet: "" },
      { title: "Hùng", url: "https://cafef.vn/hung.chn", snippet: "" },
    ]);
    assert.equal(result.social[0]?.network, "forum");
    assert.equal(result.web[0]?.url, "https://cafef.vn/hung.chn");
  });

  it("tags a free-text search without filtering", () => {
    const result = tagWebHits([{ title: "x", url: "https://tiktok.com/@a", snippet: "" }, { title: "y", url: "https://y.vn", snippet: "" }]);
    assert.equal(result.social[0]?.network, "tiktok");
    assert.equal(result.web.length, 1);
  });

  it("reads titles with their snippets", () => {
    const html = `<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fa.vn%2F1">A <b>Hùng</b></a>
      <a class="result__snippet" href="x">Giám đốc <b>Hưng Thịnh</b></a>
      <a class="result__a" href="https://b.vn/2">B</a>`;
    assert.deepEqual(parseDuckDuckGoHtml(html), [
      { title: "A Hùng", url: "https://a.vn/1", snippet: "Giám đốc Hưng Thịnh" },
      { title: "B", url: "https://b.vn/2", snippet: "" },
    ]);
  });

  it("reads Serper and Brave answers, dropping rows without a public link", () => {
    assert.deepEqual(
      parseSerperJson({ organic: [{ title: "A &amp; B", link: "https://a.vn/1", snippet: "Giám đốc" }, { title: "x", link: "http://localhost/x" }, { title: "y" }] }),
      [{ title: "A & B", url: "https://a.vn/1", snippet: "Giám đốc" }],
    );
    assert.deepEqual(parseBraveJson({ web: { results: [{ title: "B", url: "https://b.vn/2", description: "<strong>Hùng</strong> nói" }] } }), [
      { title: "B", url: "https://b.vn/2", snippet: "Hùng nói" },
    ]);
    assert.deepEqual(parseSerperJson(null), []);
    assert.deepEqual(parseBraveJson({ web: {} }), []);
  });

  it("asks Gemini for tagged lines about this person", () => {
    const prompt = personAiPrompt(person, "dự án Thủ Đức");
    assert.ok(prompt.includes("- Đơn vị làm việc: Công ty Hưng Thịnh") && prompt.includes("dự án Thủ Đức") && prompt.includes("[SURE]"));
    assert.ok(prompt.includes("Mọi diễn đàn") && prompt.includes("site:facebook.com") && prompt.includes("inurl:thread"));
  });

  it("keeps only grounded pages, with the verdict of the line that cites them", () => {
    const text = [
      "SUMMARY: Ông Hùng là giám đốc Hưng Thịnh.",
      "[SURE] Facebook Nguyễn Văn Hùng — Trang cá nhân, làm ở Hưng Thịnh",
      "[MAYBE] Bài CafeF — Một người cùng tên",
      "[OTHER] Bài CAND — Người cùng tên sinh 1979",
    ].join("\n");
    const answer = parseGroundedResponse({
      candidates: [
        {
          content: { parts: [{ text }] },
          groundingMetadata: {
            groundingChunks: [{ web: { uri: "r0", title: "facebook.com" } }, { web: { uri: "r1", title: "cafef.vn" } }, { web: { uri: "r2", title: "x.vn" } }],
            groundingSupports: [
              { segment: { text: "Trang cá nhân, làm ở Hưng Thịnh" }, groundingChunkIndices: [0] },
              { segment: { text: "Một người cùng tên" }, groundingChunkIndices: [1, 9] },
              { segment: { text: "Người cùng tên sinh 1979" }, groundingChunkIndices: [2] },
            ],
          },
        },
      ],
    });
    const result = groundedToPersonResult(answer, ["https://www.facebook.com/hung", "https://cafef.vn/a.chn", "https://x.vn/z"]);
    assert.equal(result.summary, "Ông Hùng là giám đốc Hưng Thịnh.");
    assert.deepEqual(result.social.map((hit) => [hit.network, hit.match, hit.title, hit.snippet]), [["facebook", "strong", "Facebook Nguyễn Văn Hùng", "Trang cá nhân, làm ở Hưng Thịnh"]]);
    assert.deepEqual(result.web.map((hit) => [hit.url, hit.match]), [["https://cafef.vn/a.chn", "name"]]);
    // An unresolved link is dropped.
    assert.equal(groundedToPersonResult(answer, [null, null, null]).social.length, 0);
  });
});

describe("person facts for the AI", () => {
  it("passes hometown notes, experience and sector, once each", () => {
    const known = personKnownFacts([
      { key: "birth_date", value: "12/03/1975" },
      { key: "hometown", value: "Quảng Ngãi" },
      { key: "experience", value: "Đã từng dạy vật lý và bóng bàn" },
      { key: "experience", value: "Đã từng dạy vật lý và bóng bàn" },
      { key: "phone", value: "0900000000" },
      { key: "sector", value: " " },
    ]);
    assert.deepEqual(known, [
      { label: "Ngày sinh", value: "12/03/1975" },
      { label: "Quê quán", value: "Quảng Ngãi" },
      { label: "Kinh nghiệm / nghề", value: "Đã từng dạy vật lý và bóng bàn" },
    ]);
    const prompt = personAiPrompt({ name: "Lý Thanh Cần", company: "Trường X", title: "", known });
    assert.ok(prompt.includes("- Đơn vị làm việc: Trường X") && prompt.includes("- Quê quán: Quảng Ngãi") && !prompt.includes("0900000000"));
  });
});

describe("nothing found", () => {
  it("shows no page when no line cites one", () => {
    const answer = { text: "SUMMARY: Không tìm thấy thông tin công khai.", sources: [{ uri: "r0", title: "vov.vn" }], supports: [] };
    const result = groundedToPersonResult(answer, ["https://vov.vn/a"]);
    assert.equal(result.summary, "Không tìm thấy thông tin công khai.");
    assert.deepEqual([result.web, result.social], [[], []]);
  });
});

describe("search by phone", () => {
  it("writes the number as pages do and counts a page with it as this person", () => {
    const withPhone = { ...person, phone: "+84 901 234 567" };
    const queries = personQueries(withPhone);
    assert.ok(queries.web.includes('"0901234567" OR "+84901234567"'));
    assert.ok(queries.social.some((item) => item.query === '"0901234567" OR "+84901234567" site:facebook.com'));
    const hit = { title: "Cho thuê nhà, LH 0901 234 567", url: "https://www.facebook.com/abc", snippet: "" };
    // The number alone is only a lead; the number on a page that also names them is a strong match.
    assert.equal(personMatch(hit, withPhone), "name");
    assert.equal(personMatch({ ...hit, title: "Nguyễn Văn Hùng, LH 0901 234 567" }, withPhone), "strong");
    assert.equal(personMatch(hit, person), null);
    assert.ok(personAiPrompt(withPhone).includes("0901234567 / +84901234567 / 0901 234 567"));
    assert.ok(!personAiPrompt(person).includes("Số điện thoại"));
  });

  it("opens WhatsApp with the country code", () => {
    assert.equal(whatsappHref("0901 234 567"), "https://wa.me/84901234567");
    assert.equal(whatsappHref("12"), null);
  });
});

describe("name must be written together", () => {
  it("rejects a page that only has the words of the name apart", () => {
    const dong = { name: "Lê Viễn Đông", company: "Thịnh Nguyên", title: "" };
    assert.equal(personMatch({ title: "Làm khung bằng khen pha lê - In Viễn Đông", url: "https://inviendong.com/p", snippet: "" }, dong), null);
    assert.equal(personMatch({ title: "Luật sư Lê Viễn Đông", url: "http://dl-partner.com/le-vien-dong-2/", snippet: "" }, dong), "name");
  });
});
