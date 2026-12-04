import type { useScaAnalysis } from "@/hooks/sca/useScaAnalysis";
import type { useScaInlineSave } from "@/hooks/sca/useScaInlineSave";
import type { ScaDossier, ScaTabId } from "@/lib/sca/types";

/** What every section of a saved dossier gets (the web's `panelFor` closure). */
export type PanelProps = {
  dossier: ScaDossier;
  headline: string;
  ai: ReturnType<typeof useScaAnalysis>;
  inline: ReturnType<typeof useScaInlineSave>;
  /** Jump to another section. */
  onTab: (id: ScaTabId) => void;
};
