import { useState, type ComponentType } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import {
  CopyCheck,
  FileSpreadsheet,
  FileUp,
  Globe,
  List,
  ListPlus,
  Plus,
  ScanLine,
  Sparkles,
} from "lucide-react-native";
import { useRouter } from "expo-router";
import { t } from "../lib/strings";
import { color } from "../lib/theme";

type Icon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

type MenuItem = {
  key: string;
  label: string;
  Icon: Icon;
  href?: string | { pathname: string; params?: Record<string, string> };
  action?: "scan_dup";
  dividerBefore?: boolean;
};

/** Giống DirectoryAddMenu trên web SCA Contact Source. */
const SOURCE_ITEMS: MenuItem[] = [
  { key: "manual", label: t.sourceAddManual, Icon: Plus, href: { pathname: "/add", params: { stage: "source" } } },
  { key: "scan", label: t.sourceScanCard, Icon: ScanLine, href: { pathname: "/source-scan", params: { mode: "card" } } },
  { key: "notes", label: t.sourceNotes, Icon: ListPlus, href: "/source-notes" },
  { key: "relAdd", label: t.sourceRelAdd, Icon: Plus, href: { pathname: "/add", params: { stage: "source" } } },
  { key: "relLists", label: t.sourceRelLists, Icon: List, href: "/source-notes" },
  {
    key: "excel",
    label: t.sourceImportExcel,
    Icon: FileSpreadsheet,
    href: { pathname: "/source-import", params: { kind: "csv" } },
    dividerBefore: true,
  },
  { key: "vcf", label: t.sourceImportVcf, Icon: FileUp, href: { pathname: "/source-import", params: { kind: "vcf" } } },
  { key: "google", label: t.sourceGoogle, Icon: Globe, href: "/source-integrations" },
  { key: "dup", label: "Quét trùng", Icon: CopyCheck, action: "scan_dup", dividerBefore: true },
];

/** Smart Contact (/sca): thêm hồ sơ + AI; import nếu cần. */
const SMART_ITEMS: MenuItem[] = [
  { key: "manual", label: t.sourceAddManual, Icon: Plus, href: { pathname: "/add", params: { stage: "smart" } } },
  { key: "ai", label: t.sourceAiQuick, Icon: Sparkles, href: "/smart-input" },
  { key: "chat", label: "Chat AI", Icon: Sparkles, href: "/chat-ai" },
  { key: "scan", label: t.sourceScanCard, Icon: ScanLine, href: { pathname: "/source-scan", params: { mode: "card" } } },
  { key: "map", label: "Bản đồ quan hệ", Icon: List, href: "/power-map" },
];

export function DirectoryAddMenu({
  stage = "source",
  onScanDup,
}: {
  stage?: "source" | "smart";
  onScanDup?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const items = stage === "smart" ? SMART_ITEMS : SOURCE_ITEMS;

  return (
    <>
      <Pressable accessibilityLabel={t.addContact} onPress={() => setOpen(true)} style={styles.fab}>
        <Plus size={22} color={color.white} strokeWidth={2.4} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.menuWrap} pointerEvents="box-none">
            <Pressable style={styles.menu} onPress={(e) => e.stopPropagation()}>
              {items.map((item) => {
                const Icon = item.Icon;
                return (
                  <View key={item.key}>
                    {item.dividerBefore ? <View style={styles.divider} /> : null}
                    <Pressable
                      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                      onPress={() => {
                        setOpen(false);
                        if (item.action === "scan_dup") {
                          onScanDup?.();
                          return;
                        }
                        if (item.href) router.push(item.href as never);
                      }}
                    >
                      <Icon size={15} color={color.slate700} strokeWidth={2.2} />
                      <Text style={styles.itemLabel}>{item.label}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#059669",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.18)" },
  menuWrap: { position: "absolute", top: 56, right: 12 },
  menu: {
    width: 240,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.slate200,
    backgroundColor: color.white,
    padding: 4,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  divider: { marginVertical: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  itemPressed: { backgroundColor: color.slate50 },
  itemLabel: { fontSize: 14, fontWeight: "500", color: color.slate700 },
});
