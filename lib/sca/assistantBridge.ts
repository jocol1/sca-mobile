"use client";

import { useSyncExternalStore } from "react";

import { setChatbotTakeoverOpen } from "./chatbotTakeover";
import type { ScaIntent } from "./core/intent";
import type { ScaDraftField, ScaSavedField } from "./types";

/**
 * Links the SCA assistant (mounted once for the whole SCA section) with the /sca workspace,
 * which may or may not be on screen. Module state: one assistant, one workspace at a time.
 */
export type ScaDraftSeed = { note: string; fields: ScaDraftField[]; dossierId?: string; confirmed?: boolean };
export type ScaDraftResult = { added: number; openNew: boolean };
type DraftHandler = (note: string, fields: ScaDraftField[]) => ScaDraftResult;
type DraftContext = () => ScaSavedField[] | null;

let request: { mode: ScaIntent | null; seq: number } = { mode: null, seq: 0 };
const listeners = new Set<() => void>();
let draftHandler: DraftHandler | null = null;
let draftContext: DraftContext | null = null;
let pendingDraft: ScaDraftSeed | null = null;

/** Open the assistant from any SCA screen, optionally on a given mode. */
export function requestScaAssistant(mode?: ScaIntent) {
  request = { mode: mode ?? null, seq: request.seq + 1 };
  listeners.forEach((listener) => listener());
  setChatbotTakeoverOpen(true);
}

export function useScaAssistantRequest() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => request,
    () => request,
  );
}

/**
 * The /sca workspace registers while mounted, so a draft lands in the person or form on screen.
 * context = that person's fields right now (unsaved edits included), so the AI adds only what is new.
 */
export function registerScaDraftHandler(handler: DraftHandler, context?: DraftContext): () => void {
  draftHandler = handler;
  draftContext = context ?? null;
  return () => {
    if (draftHandler === handler) {
      draftHandler = null;
      draftContext = null;
    }
  };
}

/** Fields of the person on screen, or null on the list / outside /sca. */
export function currentScaDraftContext(): ScaSavedField[] | null {
  return draftContext?.() ?? null;
}

export function applyScaDraft(note: string, fields: ScaDraftField[]): ScaDraftResult | null {
  return draftHandler ? draftHandler(note, fields) : null;
}

/**
 * Draft waiting for the screen about to open: the new-person form (/sca?new=1), or, with dossierId,
 * that person (/sca?id=…) so it opens with the draft merged in for review.
 */
export function setPendingScaDraft(seed: ScaDraftSeed) {
  pendingDraft = seed;
}

/** For the new-person form; a draft meant for an existing person stays for that person. */
export function takePendingScaDraft(): ScaDraftSeed | null {
  if (!pendingDraft || pendingDraft.dossierId) return null;
  const seed = pendingDraft;
  pendingDraft = null;
  return seed;
}

/** The waiting draft for this screen without taking it (render may run twice); take it once shown. */
export function peekPendingScaDraft(dossierId?: string): ScaDraftSeed | null {
  return pendingDraft && (pendingDraft.dossierId ?? null) === (dossierId ?? null) ? pendingDraft : null;
}

export function takePendingScaDraftFor(dossierId: string): ScaDraftSeed | null {
  if (pendingDraft?.dossierId !== dossierId) return null;
  const seed = pendingDraft;
  pendingDraft = null;
  return seed;
}
