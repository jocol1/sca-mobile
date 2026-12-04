import { scaRequest } from "@/lib/sca/http";
import { useQuery } from "@tanstack/react-query";
import type { SmartMessagePeer } from "@/lib/sca/core/smartMessages";
import { scaErrorText } from "@/lib/sca/i18n/scaText";

export const SMART_MESSAGE_PEERS_KEY = ["sca", "message-peers"] as const;

export function useSmartMessagePeers() {
  return useQuery({
    queryKey: SMART_MESSAGE_PEERS_KEY,
    queryFn: async () => {
      const res = await scaRequest("/api/sca/smart-message-peers");
      const body = (await res.json().catch(() => null)) as { peers?: SmartMessagePeer[]; error?: string } | null;
      if (!res.ok) throw new Error(scaErrorText(body?.error, "errorPeers"));
      return body?.peers ?? [];
    },
    staleTime: 30_000,
  });
}
