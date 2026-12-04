import { scaRequest } from "@/lib/sca/http";
import { appendPickedFile, pickedFileText, type ScaPickedFile } from "./pickedFile";
import { appendSmartInput, scanDraftToNote, smartInputFileKind } from "@/lib/sca/core/smartInput";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

async function postFile(url: string, field: string, file: ScaPickedFile): Promise<unknown> {
  const body = new FormData();
  await appendPickedFile(body, field, file);
  const response = await scaRequest(url, { method: "POST", body });
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok || !data) throw new Error(scaErrorText(data?.error, "errorReadFile"));
  return data;
}

/**
 * Turn a picked file into text for the Smart Input box: local read for .txt,
 * existing scan APIs for images and PDFs.
 */
export async function readSmartInputFile(file: ScaPickedFile, current: string): Promise<string> {
  const kind = smartInputFileKind(file);
  if (kind === "unsupported") throw new Error("unsupported");
  if (kind === "text") return appendSmartInput(current, await pickedFileText(file));
  if (kind === "image") {
    const data = (await postFile("/api/smart-contact-ai/scan/card", "file", file)) as { draft?: Parameters<typeof scanDraftToNote>[0] };
    const note = scanDraftToNote(data.draft ?? {});
    if (!note) throw new Error("empty");
    return appendSmartInput(current, note);
  }
  const data = (await postFile("/api/smart-contact-ai/scan/document", "files", file)) as {
    draft?: { ocrText?: string; summary?: string };
  };
  const note = scanDraftToNote({ ocrText: data.draft?.ocrText, summary: data.draft?.summary });
  if (!note) throw new Error("empty");
  return appendSmartInput(current, note);
}
