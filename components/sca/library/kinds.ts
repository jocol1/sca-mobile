import { FileText, Image as ImageIcon, Link2, Newspaper, StickyNote, type LucideIcon } from "lucide-react-native";
import type { LibraryKind } from "@/lib/sca/core/library";
import { tw } from "@/lib/sca/theme";

export const KIND_ICON: Record<LibraryKind, LucideIcon> = { file: FileText, image: ImageIcon, link: Link2, article: Newspaper, note: StickyNote };

export const KIND_TONE: Record<LibraryKind, { background: string; ink: string }> = {
  file: { background: tw.blue50, ink: tw.blue700 },
  image: { background: tw.violet50, ink: tw.violet700 },
  link: { background: tw.emerald50, ink: tw.emerald700 },
  article: { background: tw.amber50, ink: tw.amber800 },
  note: { background: tw.slate100, ink: tw.slate600 },
};
