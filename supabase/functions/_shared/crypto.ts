const encoder = new TextEncoder();
const decoder = new TextDecoder();

function secretBytes(): Uint8Array {
  const raw = Deno.env.get("AI_KEY_SECRET") ?? "";
  if (raw.length < 16) throw new Error("AI_KEY_SECRET chưa cấu hình.");
  return encoder.encode(raw.padEnd(32, "0").slice(0, 32));
}

async function key(): Promise<CryptoKey> {
  const secret = secretBytes();
  const raw = new Uint8Array(secret.byteLength);
  raw.set(secret);
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), encoder.encode(plain));
  const out = new Uint8Array(iv.length + sealed.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(sealed), iv.length);
  let bin = "";
  for (const byte of out) bin += String.fromCharCode(byte);
  return btoa(bin);
}

export async function decryptSecret(ciphertext: string): Promise<string> {
  const bin = atob(ciphertext);
  const raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const iv = raw.slice(0, 12);
  const data = raw.slice(12);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await key(), data);
  return decoder.decode(plain);
}

export function last4(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= 4 ? trimmed : trimmed.slice(-4);
}
