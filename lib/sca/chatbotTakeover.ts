import { useSyncExternalStore } from "react";

/**
 * Lets one page take over the global floating chatbot button (FloatingChatbot):
 * while a page holds it, the button opens that page's own assistant instead of the task chat.
 * The chatbot module stays unaware of which feature is borrowing it.
 */
export type ChatbotTakeover = {
  owner: string | null;
  open: boolean;
  /** Optional FAB image while this owner holds the button (e.g. SCA Smart AI mascot). */
  fabImageUrl?: string | null;
};

export type ClaimChatbotOptions = {
  fabImageUrl?: string | null;
};

const IDLE: ChatbotTakeover = { owner: null, open: false, fabImageUrl: null };
let state: ChatbotTakeover = IDLE;
const listeners = new Set<() => void>();

function emit(next: ChatbotTakeover) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Take the button; returns a release that only frees it if this owner still holds it. */
export function claimChatbot(owner: string, options?: ClaimChatbotOptions): () => void {
  emit({ owner, open: false, fabImageUrl: options?.fabImageUrl ?? null });
  return () => {
    if (state.owner === owner) emit(IDLE);
  };
}

export function setChatbotTakeoverOpen(open: boolean) {
  if (state.owner && state.open !== open) emit({ ...state, open });
}

export function useChatbotTakeover(): ChatbotTakeover {
  return useSyncExternalStore(subscribe, () => state, () => IDLE);
}
