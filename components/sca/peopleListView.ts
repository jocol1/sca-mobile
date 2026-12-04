import type { ScaListFilter } from "@/lib/sca/core/person";
import type { ScaDossier } from "@/lib/sca/types";

/** Shared by the phone list and the 768px+ table (web `PeopleMobileList` / `PeopleDesktopList`). */
export type PeopleListViewProps = {
  visible: ScaDossier[];
  /** No saved person at all (not just none matching). */
  empty: boolean;
  loading: boolean;
  error: boolean;
  query: string;
  onQuery: (value: string) => void;
  filter: ScaListFilter;
  onFilter: (value: ScaListFilter) => void;
  /** Absent until the screen it leads to exists; the control is then not shown. */
  onOpen?: (dossier: ScaDossier) => void;
  onAddPerson?: () => void;
  onAiAdd?: () => void;
  onRetry?: () => void;
  canPick: boolean;
  picked: Set<string>;
  allVisiblePicked: boolean;
  onTogglePicked: (id: string) => void;
  onToggleAllVisible: () => void;
  onToggleFavorite: (dossier: ScaDossier) => void;
  onDoneSelect: () => void;
  rowMenu: (dossier: ScaDossier) => { onLongPress: () => void; delayLongPress: number };
};

export const FILTER_LABEL = {
  all: "filterAll",
  recent: "filterRecent",
  favorite: "filterFavorite",
  company: "filterCompany",
} as const;
