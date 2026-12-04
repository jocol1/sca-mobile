const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const BRACKETED = new RegExp(`\\s*[(\\[]\\s*(?:(?:dossier_)?id\\s*:?\\s*)?${UUID}\\s*[)\\]]`, "gi");
const LABELLED = new RegExp(`(?:(?:dossier_)?id\\s*:?\\s*)${UUID}(?:\\s*[;,]\\s*)?`, "gi");
const BARE = new RegExp(`\\s*${UUID}`, "gi");

/** Ids are for the machine: the model may copy them into its words, people should never see them. */
export function stripIds(text: string): string {
  return text.replace(BRACKETED, "").replace(LABELLED, "").replace(BARE, "");
}
