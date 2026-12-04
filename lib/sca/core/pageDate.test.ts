import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePageDate, pageDateFromHtml, pageTitleFromHtml } from "./pageDate";

const NOW = new Date("2026-11-06T00:00:00Z");

describe("page date", () => {
  it("reads ISO, slashed and day-first dates, and rejects nonsense", () => {
    assert.equal(normalizePageDate("2026-05-05T10:00:00+07:00", NOW), "2026-05-05");
    assert.equal(normalizePageDate("2021/5/3", NOW), "2021-05-03");
    assert.equal(normalizePageDate("23/05/2021 10:30", NOW), "2021-05-23");
    assert.equal(normalizePageDate("2099-01-01", NOW), null, "not in the future");
    assert.equal(normalizePageDate("1850-01-01", NOW), null);
    assert.equal(normalizePageDate("2026-13-40", NOW), null);
    assert.equal(normalizePageDate("hôm qua", NOW), null);
  });

  it("prefers the news meta tags", () => {
    const html = `<head><meta property="og:title" content="x"><meta property="article:published_time" content="2025-03-04T08:00:00+07:00"></head>
      <script type="application/ld+json">{"datePublished":"2020-01-01T00:00:00Z"}</script>`;
    assert.equal(pageDateFromHtml(html, NOW), "2025-03-04");
  });

  it("reads the meta tag whatever the attribute order", () => {
    assert.equal(pageDateFromHtml(`<meta content="2024-09-10" itemprop="datePublished">`, NOW), "2024-09-10");
  });

  it("falls back to JSON-LD, then to <time>", () => {
    assert.equal(pageDateFromHtml(`<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2023-06-15T09:00:00+07:00"}</script>`, NOW), "2023-06-15");
    assert.equal(pageDateFromHtml(`<p>Đăng bởi A <time datetime="2022-12-01T00:00:00">01/12/2022</time></p>`, NOW), "2022-12-01");
  });

  it("is null when the page has no date", () => {
    assert.equal(pageDateFromHtml("<html><body>Không có ngày</body></html>", NOW), null);
  });
});

describe("page date — other places sites write it", () => {
  it("reads a site's own meta name, a data attribute, a JSON key and a bare timestamp", () => {
    assert.equal(pageDateFromHtml(`<meta name="article:publish_date" content="2026-07-20T08:48:28">`, NOW), "2026-07-20");
    assert.equal(pageDateFromHtml(`<span class="date" data-published="2026-07-20T08:48:28">20/07/2026</span>`, NOW), "2026-07-20");
    assert.equal(pageDateFromHtml(`<script>window.__DATA__={"publishedAt":"2026-07-20T08:48:28"}</script>`, NOW), "2026-07-20");
    assert.equal(pageDateFromHtml(`<div class="meta">Cập nhật 2026-07-20T08:48:28</div>`, NOW), "2026-07-20");
  });
});

describe("page date — build time", () => {
  it("skips a bare timestamp from today (when the page was generated)", () => {
    assert.equal(pageDateFromHtml(`<div>2026-11-06T09:00:00</div>`, new Date(2026, 10, 6, 12)), null);
    assert.equal(pageDateFromHtml(`<div>2026-11-06T09:00:00 … 2026-07-20T08:48:28</div>`, new Date(2026, 10, 6, 12)), "2026-07-20");
  });
});

describe("page title", () => {
  it("prefers the title the site shares, decoding entities", () => {
    const html = `<head><title>Trang chủ | Báo X</title><meta property="og:title" content="Đồng chí Lê Minh Tuấn giữ chức Bí thư &amp; Chỉ huy trưởng"></head>`;
    assert.equal(pageTitleFromHtml(html), "Đồng chí Lê Minh Tuấn giữ chức Bí thư & Chỉ huy trưởng");
  });

  it("falls back to twitter:title, then the page title", () => {
    assert.equal(pageTitleFromHtml(`<meta name="twitter:title" content="Bài A">`), "Bài A");
    assert.equal(pageTitleFromHtml(`<title>\n  Bài &#7843;nh  \n</title>`), "Bài ảnh");
  });

  it("is null when the page has no title", () => {
    assert.equal(pageTitleFromHtml("<html><body>x</body></html>"), null);
  });
});
