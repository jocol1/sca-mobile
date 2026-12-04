import assert from "node:assert/strict";
import { test } from "node:test";
import { appendSmartInput, scanDraftToNote, smartInputFileKind } from "./smartInput";

test("file pickers keep text, images, and PDFs, and reject office files", () => {
  assert.equal(smartInputFileKind({ name: "ghi-chu.txt", type: "text/plain" }), "text");
  assert.equal(smartInputFileKind({ name: "note.md", type: "" }), "text");
  assert.equal(smartInputFileKind({ name: "the.jpg", type: "image/jpeg" }), "image");
  assert.equal(smartInputFileKind({ name: "hop-dong.pdf", type: "application/pdf" }), "pdf");
  assert.equal(smartInputFileKind({ name: "cv.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), "unsupported");
});

test("new chunks sit under the current note and stop at the extract limit", () => {
  assert.equal(appendSmartInput("", "  anh Nam TGĐ  "), "anh Nam TGĐ");
  assert.equal(appendSmartInput("đã gặp", "cam kết tuần sau"), "đã gặp\n\ncam kết tuần sau");
  assert.equal(appendSmartInput("hello world extra", "more", 11), "hello world");
});

test("a scanned card becomes a readable note", () => {
  assert.equal(
    scanDraftToNote({
      full_name: "Nguyễn Văn Nam",
      nickname: "Anh Nam",
      job_title: "TGĐ",
      company: "A8",
      phone: "0901234567",
      notes: "Gặp ở Đà Nẵng",
    }),
    ["Họ tên: Nguyễn Văn Nam", "Bí danh: Anh Nam", "Chức vụ: TGĐ", "Công ty: A8", "Điện thoại: 0901234567", "Gặp ở Đà Nẵng"].join("\n"),
  );
  assert.equal(scanDraftToNote({ ocrText: "OCR thô", summary: "tóm tắt" }), "OCR thô");
});
