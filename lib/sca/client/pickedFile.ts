import { Platform } from "react-native";

/** A file chosen with expo-document-picker / expo-image-picker; stands where the web passes a DOM `File`. */
export type ScaPickedFile = { uri: string; name: string; type: string; size: number };

export async function pickedFileText(file: ScaPickedFile): Promise<string> {
  if (Platform.OS === "web") return (await fetch(file.uri)).text();
  const { File } = await import("expo-file-system");
  return new File(file.uri).text();
}

export async function pickedFileBytes(file: ScaPickedFile): Promise<ArrayBuffer> {
  if (Platform.OS === "web") return (await fetch(file.uri)).arrayBuffer();
  const { File } = await import("expo-file-system");
  return new File(file.uri).arrayBuffer();
}

/** expo/fetch takes Blob-like parts only: a `{ uri }` object is rejected. */
export async function appendPickedFile(form: FormData, field: string, file: ScaPickedFile): Promise<void> {
  if (Platform.OS === "web") {
    form.append(field, await (await fetch(file.uri)).blob(), file.name);
    return;
  }
  const { File } = await import("expo-file-system");
  form.append(field, new File(file.uri) as unknown as Blob);
}
