import AsyncStorage from "@react-native-async-storage/async-storage";
import { scaRequest } from "@/lib/sca/http";
import { useCallback, useEffect, useRef, useState } from "react";
import { MENTION_SPLIT_MAX, type MentionParts } from "@/lib/sca/core/mentionSplit";
import { splitMention } from "@/lib/sca/core/networkNotes";

const STORE = "sca-mention-split-v4";
const STORE_MAX = 300;

type Cache = Record<string, MentionParts>;

const squash = (text: string) => text.replace(/\s+/g, " ").trim();

async function readStore(): Promise<Cache> {
  try {
    return JSON.parse((await AsyncStorage.getItem(STORE)) ?? "{}") as Cache;
  } catch {
    return {};
  }
}

async function writeStore(cache: Cache) {
  try {
    const entries = Object.entries(cache).slice(-STORE_MAX);
    await AsyncStorage.setItem(STORE, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* storage unavailable: the split is just asked again next time */
  }
}

/**
 * AI splits each mentioned sentence into a short name and a note; the answer is remembered on this device, so a
 * sentence is only asked once. Until it arrives (or if it fails) the text is split at its first colon.
 */
export type MentionView = { name: string; title: string; company: string; sector: string; phone: string; detail: string };

export function useMentionSplit(texts: readonly string[]): (text: string) => MentionView {
  const [cache, setCache] = useState<Cache>({});
  const asked = useRef(new Set<string>());
  const key = texts.map(squash).join("\n");

  useEffect(() => {
    void readStore().then(setCache);
  }, []);

  useEffect(() => {
    void (async () => {
      const stored = await readStore();
      const missing = [...new Set(key.split("\n").filter(Boolean))].filter((text) => !stored[text] && !asked.current.has(text)).slice(0, MENTION_SPLIT_MAX);
      if (missing.length === 0) return;
      missing.forEach((text) => asked.current.add(text));
      try {
        const response = await scaRequest("/api/sca/mention-split", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texts: missing }),
        });
        const body = (await response.json().catch(() => null)) as { items?: ({ text: string } & MentionParts)[] } | null;
        if (!response.ok || !body?.items) throw new Error("split failed");
        const next = { ...(await readStore()) };
        for (const item of body.items) next[item.text] = { name: item.name, title: item.title ?? "", company: item.company ?? "", sector: item.sector ?? "", phone: item.phone ?? "", note: item.note };
        await writeStore(next);
        setCache(next);
      } catch {
        // Allow another try on the next visit; the colon split keeps the page readable meanwhile.
        missing.forEach((text) => asked.current.delete(text));
      }
    })();
  }, [key]);

  return useCallback(
    (text: string) => {
      const parts = cache[squash(text)];
      if (parts) return { name: parts.name, title: parts.title, company: parts.company ?? "", sector: parts.sector ?? "", phone: parts.phone ?? "", detail: parts.note };
      const fallback = splitMention(text);
      return { name: fallback.name, title: "", company: "", sector: "", phone: "", detail: fallback.detail };
    },
    [cache],
  );
}
