import { CheckSquare, Copy, Pin, Share2, Trash2, UserMinus, type LucideIcon } from "lucide-react-native";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dossierHeadline } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";

type PersonContextMenuProps = {
  dossier: ScaDossier;
  busy?: boolean;
  canDemote?: boolean;
  canDelete?: boolean;
  onClose: () => void;
  onPin: () => void;
  onShare: () => void;
  onDuplicate: () => void;
  onSelectMany?: () => void;
  onDemote: () => void;
  onDelete: () => void;
};

/** The web's touch variant: a bottom action sheet opened by a long press. */
export function PersonContextMenu({ dossier, busy, canDemote, canDelete, onClose, onPin, onShare, onDuplicate, onSelectMany, onDemote, onDelete }: PersonContextMenuProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const item = (Icon: LucideIcon, label: string, action: () => void, danger = false) => (
    <Pressable
      key={label}
      accessibilityRole="menuitem"
      disabled={busy}
      onPress={() => {
        onClose();
        action();
      }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed, busy && styles.disabled]}
    >
      <Icon size={20} color={danger ? tw.rose600 : tw.slate500} />
      <Text style={[styles.label, danger && { color: tw.rose600 }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { paddingBottom: Math.max(12, insets.bottom) }]}>
        <Pressable accessibilityLabel={t("sca", "close")} style={styles.backdrop} onPress={onClose} />
        <View accessibilityRole="menu" accessibilityLabel={`${t("sca", "contactMenu")}: ${dossierHeadline(dossier)}`} style={styles.sheet}>
          <Text numberOfLines={1} style={styles.heading}>
            {dossierHeadline(dossier)}
          </Text>
          {item(Pin, t("sca", dossier.pinnedAt ? "unpinContact" : "pinContact"), onPin)}
          {item(Share2, t("sca", "shareContact"), onShare)}
          {item(Copy, t("sca", "duplicateContact"), onDuplicate)}
          {onSelectMany ? item(CheckSquare, t("sca", "selectMany"), onSelectMany) : null}
          {canDemote ? item(UserMinus, t("sca", "removeFromSmart"), onDemote) : null}
          {canDelete ? (
            <>
              <View style={styles.rule} />
              {item(Trash2, t("sca", "deleteContact"), onDelete, true)}
            </>
          ) : null}
          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [styles.item, styles.center, pressed && styles.pressed]}>
              <Text style={[styles.label, { fontFamily: font.semibold }]}>{t("sca", "close")}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end", paddingHorizontal: 12 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderRadius: 20, backgroundColor: tw.white, overflow: "hidden", width: "100%", maxWidth: 480, alignSelf: "center" },
  heading: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, textAlign: "center", fontFamily: font.medium, fontSize: 13, color: tw.slate400 },
  item: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
  center: { justifyContent: "center" },
  pressed: { backgroundColor: tw.slate100 },
  disabled: { opacity: 0.5 },
  label: { fontFamily: font.regular, fontSize: 17, color: tw.slate800 },
  rule: { marginVertical: 4, height: StyleSheet.hairlineWidth, backgroundColor: tw.slate200 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tw.slate200 },
});
