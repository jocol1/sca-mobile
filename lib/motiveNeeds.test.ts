import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyMotiveSuggestion,
  displayMotiveNeeds,
  extractMotiveTags,
  formatMotiveFields,
  parseMotiveFields,
  parseMotiveNeeds,
  MOTIVE_LEVELS,
  MOTIVE_PYRAMID_TAGS,
  readMotiveSuggestion,
  storedMotiveLabel,
} from "./motiveNeeds.ts";

describe("motive needs (Maslow pyramid)", () => {
  it("reads selected labels and keeps leftover text as a note", () => {
    const parsed = parseMotiveNeeds("Tài sản, Bảo vệ, Địa vị\nMở rộng quỹ đất");
    assert.deepEqual(parsed.tags, ["status", "security", "wealth"]);
    assert.equal(parsed.note, "Mở rộng quỹ đất");
  });

  it("accepts ids, English aliases, and a tags: line", () => {
    const parsed = parseMotiveNeeds("tags:wealth,security\nLegacy, Power");
    assert.deepEqual(parsed.tags, ["legacy", "security", "power", "wealth"]);
  });

  it("treats an old free-text value as a note only", () => {
    const parsed = parseMotiveNeeds("Mở rộng quỹ đất");
    assert.deepEqual(parsed.tags, []);
    assert.equal(parsed.note, "Mở rộng quỹ đất");
  });

  it("maps Tiền and Danh tiếng onto the closest tags", () => {
    const parsed = parseMotiveNeeds("Tiền, Danh tiếng");
    assert.deepEqual(parsed.tags, ["fame", "money"]);
  });

  it("merges motive + benefit and writes labels back to motive", () => {
    const parsed = parseMotiveFields("Tài sản", "Bảo vệ\nmuốn quỹ đất");
    assert.deepEqual(parsed.tags, ["security", "wealth"]);
    assert.equal(parsed.note, "muốn quỹ đất");
    assert.deepEqual(formatMotiveFields(parsed.tags, parsed.note), {
      motive: "An ninh, Tài sản",
      benefit: "muốn quỹ đất",
    });
  });

  it("keeps leftover text on motive when nothing is ticked", () => {
    assert.deepEqual(formatMotiveFields([], "  ghi chú  "), { motive: "ghi chú", benefit: "" });
  });

  it("maps the six-level quick picks, and still reads old labels", () => {
    assert.equal(storedMotiveLabel("eat"), "Ăn uống");
    assert.equal(storedMotiveLabel("relation"), "Tình bạn");
    assert.equal(storedMotiveLabel("money"), "Tài chính");
    const parsed = parseMotiveNeeds("Cống hiến, Tâm linh, Ăn uống, Bạn bè");
    assert.deepEqual(parsed.tags, ["contribute", "relation", "eat", "spirit"]);
    assert.deepEqual(parseMotiveNeeds("Quan hệ, Tiền bạc").tags, ["relation", "money"]);
  });

  it("round-trips tags through format then parse", () => {
    const written = formatMotiveFields(["wealth", "status", "wealth"], "ghi chú");
    const round = parseMotiveFields(written.motive, written.benefit);
    assert.deepEqual(round.tags, ["status", "wealth"]);
    assert.equal(round.note, "ghi chú");
    assert.equal(storedMotiveLabel("wealth"), "Tài sản");
  });

  it("displays tags through a label fn, then the leftover note", () => {
    assert.equal(displayMotiveNeeds("Tài sản, Bảo vệ", "ghi chú", (id) => id.toUpperCase()), "SECURITY, WEALTH · ghi chú");
  });

  it("reads AI proposals into pyramid tags, including labels buried in a sentence", () => {
    assert.deepEqual(extractMotiveTags("Quyền lực, Địa vị"), ["status", "power"]);
    // inside a sentence only the boxes on the pyramid are found (Quyền lực no longer has one)
    assert.deepEqual(extractMotiveTags("Người này theo đuổi quyền lực và địa vị trong ngành."), ["status"]);
    const suggestion = readMotiveSuggestion([
      { id: "p1", key: "motive", value: "Quyền lực, Danh vọng" },
      { id: "p2", key: "benefit", value: "Muốn nắm quỹ đất" },
      { id: "p3", key: "driver", value: "Sợ mất thị phần" },
    ]);
    assert.deepEqual(suggestion.tags, ["fame", "power"]);
    assert.equal(suggestion.note, "Muốn nắm quỹ đất");
    assert.deepEqual(suggestion.ids, ["p1", "p2"]);
    const applied = applyMotiveSuggestion({ tags: ["family"], note: "" }, suggestion);
    assert.deepEqual(applied.tags, ["fame", "family", "power"]);
    assert.equal(applied.note, "Muốn nắm quỹ đất");
  });

  it("has six tiers of five values, in the order of the Maslow list", () => {
    assert.equal(MOTIVE_LEVELS.length, 6);
    assert.ok(MOTIVE_LEVELS.every((level) => level.tags.length === 5));
    assert.equal(MOTIVE_PYRAMID_TAGS.length, 30);
    assert.equal(new Set(MOTIVE_PYRAMID_TAGS).size, 30);
    const labels = (id: string) => MOTIVE_LEVELS.find((level) => level.id === id)!.tags.map(storedMotiveLabel);
    assert.deepEqual(labels("material"), ["Ăn uống", "Ngủ nghỉ", "Sức khỏe", "Nhà ở", "Tình dục"]);
    assert.deepEqual(labels("safety"), ["Tài chính", "Việc làm", "Bảo hiểm", "An ninh", "Ổn định"]);
    assert.deepEqual(labels("belong"), ["Tình yêu", "Tình bạn", "Gia đình", "Đồng nghiệp", "Cộng đồng"]);
    assert.deepEqual(labels("esteem"), ["Công nhận", "Danh tiếng", "Địa vị", "Thành tựu", "Tự tin"]);
    assert.deepEqual(labels("actualize"), ["Phát triển", "Sáng tạo", "Chinh phục", "Khám phá", "Đam mê"]);
    assert.deepEqual(labels("transcend"), ["Cống hiến", "Giúp đỡ", "Truyền cảm hứng", "Chia sẻ", "Di sản"]);
  });

  it("still reads the labels used before the change", () => {
    assert.deepEqual(parseMotiveNeeds("Bảo vệ, Nghỉ ngơi, Chỗ ở, Sứ mệnh, Được tôn trọng").tags, ["contribute", "recognition", "security", "rest", "shelter"]);
  });
});
