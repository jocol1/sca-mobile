import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addNameToPowerSlot,
  allPowerNames,
  filledPowerSlotCount,
  uniquePowerNameCount,
  isPowerMapKey,
  linkDraftToKnownPeople,
  namesForSlot,
  POWER_SLOT_KEYS,
  powerMapLayout,
  readPowerNames,
  roleFromSaid,
  splitPersonEntry,
  writePowerNames,
} from "./powerMap";

test("power map has eight slots around one person", () => {
  assert.deepEqual(POWER_SLOT_KEYS, [
    "approver",
    "respected",
    "advisor",
    "aligned",
    "introducer",
    "rival",
    "trusted",
    "influences",
  ]);
  assert.equal(isPowerMapKey("above"), true);
  assert.equal(isPowerMapKey("mentioned"), false);
});

test("layout puts eight nodes on a ring around the center", () => {
  const nodes = powerMapLayout();
  assert.equal(nodes.length, 8);
  assert.equal(nodes[0]?.key, "approver");
  assert.ok(Math.abs((nodes[0]?.x ?? 0) - 50) < 1);
  assert.ok((nodes[0]?.y ?? 50) < 20);
  for (const node of nodes) {
    assert.ok(node.x > 10 && node.x < 90);
    assert.ok(node.y > 10 && node.y < 90);
  }
});

test("names split on new lines and drop blanks", () => {
  assert.deepEqual(readPowerNames("HĐQT\nÔng B\n\nLuật sư C"), ["HĐQT", "Ông B", "Luật sư C"]);
  assert.equal(writePowerNames(["HĐQT", "  ", "hđqt", "Ông B"]), "HĐQT\nÔng B");
});

test("comma lists split into people, notes in parentheses stay attached", () => {
  assert.deepEqual(
    readPowerNames(
      "Đỗ Huy Chiến (bạn quen lâu năm), Nguyễn Phan Xuân Huy (bạn quen lâu năm), Bùi Quốc Dũng (Kế toán trưởng - bạn quen lâu năm)",
    ),
    [
      "Đỗ Huy Chiến (bạn quen lâu năm)",
      "Nguyễn Phan Xuân Huy (bạn quen lâu năm)",
      "Bùi Quốc Dũng (Kế toán trưởng - bạn quen lâu năm)",
    ],
  );
  assert.deepEqual(readPowerNames("Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)"), [
    "Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)",
  ]);
});

test("a sentence about one person stays one person", () => {
  assert.deepEqual(
    readPowerNames(
      "A Cảnh Q7 (Nguyễn Thắng Cảnh), quê Q. Liên Chiểu, Đà Nẵng, đang ở Quận 7, làm cho thuê kho bãi, có mối quan hệ thân thiết với nhiều doanh nghiệp, Nhà Bè",
    ),
    [
      "A Cảnh Q7 (Nguyễn Thắng Cảnh), quê Q. Liên Chiểu, Đà Nẵng, đang ở Quận 7, làm cho thuê kho bãi, có mối quan hệ thân thiết với nhiều doanh nghiệp, Nhà Bè",
    ],
  );
  assert.deepEqual(readPowerNames("A Cảnh, quê Đà Nẵng, Anh Tuấn, Nguyễn Văn Bình"), [
    "A Cảnh, quê Đà Nẵng",
    "Anh Tuấn",
    "Nguyễn Văn Bình",
  ]);
});

test("the AI's 'Tên - mô tả' line is one person, and every row of a slot counts", () => {
  const line = "Anh Nguyễn Thắng Cảnh - Sinh năm 1979, quê Q. Liên Chiểu, Đà Nẵng; đang ở Quận 7; làm cho thuê kho bãi";
  assert.deepEqual(readPowerNames(line), [line]);
  assert.deepEqual(splitPersonEntry(line), {
    name: "Anh Nguyễn Thắng Cảnh",
    said: "Sinh năm 1979, quê Q. Liên Chiểu, Đà Nẵng; đang ở Quận 7; làm cho thuê kho bãi",
  });
  assert.deepEqual(splitPersonEntry("A Cảnh (Nguyễn Thắng Cảnh), quê Đà Nẵng"), { name: "A Cảnh (Nguyễn Thắng Cảnh)", said: "quê Đà Nẵng" });
  assert.deepEqual(splitPersonEntry("Bùi Quốc Dũng (Kế toán trưởng - bạn quen lâu năm)"), {
    name: "Bùi Quốc Dũng",
    said: "Kế toán trưởng - bạn quen lâu năm",
  });
  assert.deepEqual(splitPersonEntry("A Cảnh (Nguyễn Thắng Cảnh)"), { name: "A Cảnh (Nguyễn Thắng Cảnh)", said: "" });
  assert.deepEqual(roleFromSaid("Kế toán trưởng - bạn quen lâu năm"), { title: "Kế toán trưởng", rest: "bạn quen lâu năm" });
  assert.deepEqual(roleFromSaid("quê Đà Nẵng"), { title: "", rest: "quê Đà Nẵng" });
  assert.deepEqual(
    namesForSlot(
      [
        { key: "influences", value: line },
        { key: "influences", value: "Chị Trần Thị Hiền - GĐ Khối QTVH" },
      ],
      "influences",
    ),
    [line, "Chị Trần Thị Hiền - GĐ Khối QTVH"],
  );
});

test("a second 'Tên - mô tả' inside a description becomes its own person", () => {
  assert.deepEqual(
    readPowerNames("Anh Cảnh - Sinh năm 1979, quê Đà Nẵng; đang ở Quận 7, Nhà Bè, Vợ chồng Vũ CAGT Nam Sài Gòn - Vợ làm Phường Tân Mỹ, quản lý đất đai"),
    ["Anh Cảnh - Sinh năm 1979, quê Đà Nẵng; đang ở Quận 7, Nhà Bè", "Vợ chồng Vũ CAGT Nam Sài Gòn - Vợ làm Phường Tân Mỹ, quản lý đất đai"],
  );
  assert.equal(splitPersonEntry("Vợ chồng Vũ CAGT Nam Sài Gòn - Vợ làm Phường Tân Mỹ").name, "Vợ chồng Vũ CAGT Nam Sài Gòn");
});

test("a description split by semicolons stays with its person", () => {
  const line = "A Cảnh Q7 (Nguyễn Thắng Cảnh), quê Q. Liên Chiểu, Đà Nẵng; đang ở Quận 7; làm cho thuê kho bãi, có mối quan hệ thân thiết với nhiều cán bộ Quận 7, Nhà Bè";
  assert.equal(readPowerNames(line).length, 1);
  assert.deepEqual(readPowerNames("Anh Tuấn; Chị Lan; Ông Bình"), ["Anh Tuấn", "Chị Lan", "Ông Bình"]);
});

test("decision slot also reads legacy above", () => {
  assert.deepEqual(
    namesForSlot(
      [
        { key: "approver", value: "HĐQT" },
        { key: "above", value: "Chủ tịch" },
      ],
      "approver",
    ),
    ["HĐQT", "Chủ tịch"],
  );
  assert.equal(
    filledPowerSlotCount([
      { key: "approver", value: "HĐQT" },
      { key: "trusted", value: "Ông B" },
      { key: "phone", value: "0901" },
    ]),
    2,
  );
});

test("adds a new name to a ring slot without duplicating", () => {
  const once = addNameToPowerSlot([{ key: "title", value: "GĐ" }], "aligned", "A Phú");
  assert.equal(once.find((field) => field.key === "aligned")?.value, "A Phú");
  const again = addNameToPowerSlot(once, "aligned", "a phú");
  assert.equal(again.find((field) => field.key === "aligned")?.value, "A Phú");
});

test("lists everyone on the map once, in slot order", () => {
  const fields = [
    { key: "approver" as const, value: "Trần Minh" },
    { key: "respected" as const, value: "Lê Quốc Bảo" },
    { key: "introducer" as const, value: "lê quốc bảo; Chị Hoa" },
  ];
  assert.deepEqual(allPowerNames(fields), [
    { name: "Trần Minh", slot: "approver" },
    { name: "Lê Quốc Bảo", slot: "respected" },
    { name: "Chị Hoa", slot: "introducer" },
  ]);
});

test("counts a person once even when they sit in several slots", () => {
  assert.equal(uniquePowerNameCount([["Lê Quốc Bảo"], ["lê quốc bảo", "Chị Hoa"], ["Chị Hoa"]]), 2);
  assert.equal(uniquePowerNameCount([[], ["  "]]), 0);
});

test("one person on the list when the same name has a title or a parenthetical", () => {
  const fields = [
    { key: "aligned" as const, value: "Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)" },
    { key: "introducer" as const, value: "Ông Lê Minh Tuấn" },
  ];
  assert.deepEqual(allPowerNames(fields), [
    { name: "Ông Lê Minh Tuấn (Chú ruột, có trong Smart Contact)", slot: "aligned" },
  ]);
  assert.equal(uniquePowerNameCount([["Ông Lê Minh Tuấn"], ["lê minh tuấn (chú ruột)"]]), 1);
});

test("rewrites extracted network names to the Smart Contact name when unique", () => {
  const phu = {
    id: "1",
    displayName: "A Phú",
    sourceText: "",
    createdAt: "2026-10-21T00:00:00Z",
    fields: [{ key: "full_name" as const, value: "Nguyễn Văn Phú", kind: "fact" as const, excerpt: "" }],
  };
  const linked = linkDraftToKnownPeople(
    [
      { id: "a", key: "trusted" as const, value: "Văn Phú — sếp", kind: "fact" as const, excerpt: "" },
      { id: "b", key: "motive" as const, value: "Văn Phú", kind: "fact" as const, excerpt: "" },
    ],
    [phu],
  );
  assert.equal(linked[0]?.value, "Nguyễn Văn Phú");
  assert.equal(linked[1]?.value, "Văn Phú");
});
