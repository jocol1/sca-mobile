import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { pickedFileBytes, type ScaPickedFile } from "./pickedFile";

const DOCUMENT_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
];

/** `<input type="file">` of the web: the photo library for pictures, the file browser for documents. */
export async function pickLibraryFile(kind: "file" | "image"): Promise<ScaPickedFile | null> {
  if (kind === "image") {
    const shot = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    const asset = shot.canceled ? undefined : shot.assets[0];
    if (!asset) return null;
    const type = asset.mimeType ?? "image/jpeg";
    const name = asset.fileName ?? `anh-${Date.now()}.${extensionOf(type)}`;
    const file = { uri: asset.uri, name, type, size: asset.fileSize ?? 0 };
    return file.size ? file : { ...file, size: (await pickedFileBytes(file)).byteLength };
  }
  const result = await DocumentPicker.getDocumentAsync({ type: DOCUMENT_TYPES, copyToCacheDirectory: true });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const file = { uri: asset.uri, name: asset.name, type: asset.mimeType ?? "application/octet-stream", size: asset.size ?? 0 };
  return file.size ? file : { ...file, size: (await pickedFileBytes(file)).byteLength };
}

function extensionOf(type: string): string {
  return type.split("/")[1]?.replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "png";
}

/** "Dán ảnh": the picture on the clipboard as an uploadable file, or null when there is none. */
export async function pasteLibraryImage(): Promise<{ file: ScaPickedFile; preview: string } | null> {
  const image = await Clipboard.getImageAsync({ format: "png" });
  if (!image) return null;
  const base64 = image.data.slice(image.data.indexOf(",") + 1);
  // Pasted pictures have no name: give each its own, so two pastes are never taken for a duplicate.
  const name = `anh-dan-${Date.now()}.png`;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const size = (base64.length / 4) * 3 - padding;
  if (Platform.OS === "web") return { file: { uri: image.data, name, type: "image/png", size }, preview: image.data };
  const { File, Paths } = await import("expo-file-system");
  const target = new File(Paths.cache, name);
  target.create({ overwrite: true });
  await target.write(base64, { encoding: "base64" });
  return { file: { uri: target.uri, name, type: "image/png", size }, preview: image.data };
}
