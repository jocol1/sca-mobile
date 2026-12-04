import { useQueryClient } from "@tanstack/react-query";
import { FolderInput, Trash2, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import { useMdUp } from "@/hooks/sca/useMdUp";
import { useRowContextMenu } from "@/hooks/sca/useRowContextMenu";
import { SCA_DOSSIERS_KEY } from "@/hooks/sca/useScaDossierList";
import { useScaFavorite } from "@/hooks/sca/useScaFavorite";
import { useScaPin } from "@/hooks/sca/useScaPin";
import { duplicateContact } from "@/lib/sca/client/duplicateContact";
import { scaAlert, scaConfirm } from "@/lib/sca/confirm";
import { dossierHeadline, dossierMatchesListFilter, dossierMatchesQuery, sortDossiers, type ScaListFilter } from "@/lib/sca/core/person";
import { useTranslation } from "@/lib/sca/i18n/useTranslation";
import { font, radius, tw } from "@/lib/sca/theme";
import type { ScaDossier } from "@/lib/sca/types";
import { PeopleDesktopList } from "./PeopleDesktopList";
import { PeopleMobileList } from "./PeopleMobileList";
import { PersonContextMenu } from "./PersonContextMenu";
import { ScaButton } from "./ScaButton";
import { ShareContactSheet } from "./ShareContactSheet";

type PeopleListProps = {
  dossiers: ScaDossier[];
  loading: boolean;
  error: boolean;
  onOpen?: (dossier: ScaDossier) => void;
  onAddPerson?: () => void;
  onAiAdd?: () => void;
  onRetry?: () => void;
  onDemoteMany?: (ids: string[]) => Promise<void>;
  /** Delete the picked people for good (beside "Về Sources" on the selection bar). */
  onDeleteMany?: (ids: string[]) => Promise<void>;
};

export function PeopleList({ dossiers, loading, error, onOpen, onAddPerson, onAiAdd, onRetry, onDemoteMany, onDeleteMany }: PeopleListProps) {
  const { t } = useTranslation();
  const mdUp = useMdUp();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ScaListFilter>("all");
  const [chosen, setPicked] = useState<Set<string>>(() => new Set());
  // People who left the list (deleted, moved back to Sources) are no longer picked.
  const picked = useMemo(() => {
    const live = new Set(dossiers.map((dossier) => dossier.id));
    return new Set([...chosen].filter((id) => live.has(id)));
  }, [chosen, dossiers]);
  const [selecting, setSelecting] = useState(false);
  const [demoting, setDemoting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [share, setShare] = useState<ScaDossier | null>(null);
  const favorite = useScaFavorite();
  const pin = useScaPin();
  const rowMenu = useRowContextMenu<ScaDossier>();
  const visible = useMemo(
    () => sortDossiers(dossiers.filter((dossier) => dossierMatchesQuery(dossier, query) && dossierMatchesListFilter(dossier, filter))),
    [dossiers, query, filter],
  );
  const visibleIds = visible.map((dossier) => dossier.id);
  const allVisiblePicked = visibleIds.length > 0 && visibleIds.every((id) => picked.has(id));

  // Android Back leaves selection, as Escape does on the web.
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelecting(false);
      setPicked(new Set());
      return true;
    });
    return () => sub.remove();
  }, [selecting]);

  function togglePicked(id: string) {
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    setPicked((current) => {
      const next = new Set(current);
      if (allVisiblePicked) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function confirmDemote(ids: string[]) {
    const list = ids.slice(0, 40);
    if (!list.length || !onDemoteMany) return;
    const message = list.length === 1 ? t("sca", "demoteConfirm") : t("sca", "demoteManyConfirm").replace("{n}", String(list.length));
    if (!(await scaConfirm(message, t("sca", "demoteShort"), t("sca", "selectCancel")))) return;
    setDemoting(true);
    void onDemoteMany(list)
      .then(() => {
        setPicked(new Set());
        setSelecting(false);
      })
      .catch((err: unknown) => scaAlert(err instanceof Error ? err.message : t("sca", "errorDemote")))
      .finally(() => setDemoting(false));
  }

  async function confirmDelete(ids: string[]) {
    const list = ids.slice(0, 40);
    if (!list.length || !onDeleteMany) return;
    const names = dossiers.filter((dossier) => list.includes(dossier.id)).map((dossier) => dossierHeadline(dossier));
    const shown = names.slice(0, 5).join(", ") + (names.length > 5 ? ` +${names.length - 5}` : "");
    const message = t("sca", "deleteManyConfirm").replace("{n}", String(list.length)).replace("{names}", shown);
    if (!(await scaConfirm(message, t("sca", "deleteShort"), t("sca", "selectCancel"), true))) return;
    setDemoting(true);
    void onDeleteMany(list)
      .then(() => {
        setPicked(new Set());
        setSelecting(false);
      })
      .catch((err: unknown) => scaAlert(err instanceof Error ? err.message : t("sca", "errorDelete")))
      .finally(() => setDemoting(false));
  }

  function duplicateOne(dossier: ScaDossier) {
    setDemoting(true);
    void duplicateContact(dossier)
      .then(() => queryClient.invalidateQueries({ queryKey: SCA_DOSSIERS_KEY }))
      .catch((err: unknown) => scaAlert(err instanceof Error ? err.message : t("sca", "errorDuplicate")))
      .finally(() => setDemoting(false));
  }

  function startSelect(dossier: ScaDossier) {
    setSelecting(true);
    setPicked(new Set([dossier.id]));
  }

  function exitSelect() {
    setSelecting(false);
    setPicked(new Set());
  }

  const openPerson = rowMenu.menu;
  const View_ = mdUp ? PeopleDesktopList : PeopleMobileList;
  const toast = favorite.error ?? pin.error ?? notice;

  return (
    <View style={styles.screen}>
      <View_
        visible={visible}
        empty={dossiers.length === 0}
        loading={loading}
        error={error}
        query={query}
        onQuery={setQuery}
        filter={filter}
        onFilter={setFilter}
        onOpen={onOpen}
        onAddPerson={onAddPerson}
        onAiAdd={onAiAdd}
        onRetry={onRetry}
        canPick={selecting}
        picked={picked}
        allVisiblePicked={allVisiblePicked}
        onTogglePicked={togglePicked}
        onToggleAllVisible={toggleAllVisible}
        onToggleFavorite={(dossier) => void favorite.toggle(dossier)}
        onDoneSelect={exitSelect}
        rowMenu={rowMenu.handlersFor}
      />
      {toast ? (
        <View pointerEvents="none" style={styles.toastRow}>
          <Text accessibilityRole="alert" style={[styles.toast, { backgroundColor: favorite.error || pin.error ? tw.red600 : tw.slate800 }]}>
            {toast}
          </Text>
        </View>
      ) : null}
      {selecting ? (
        <View pointerEvents="box-none" style={styles.barRow}>
          <View style={styles.bar}>
            <ScaButton kind="ghost" Icon={X} label={t("sca", "selectCancel")} onPress={exitSelect} />
            {picked.size > 0 ? (
              <>
                <Text style={styles.picked}>{t("sca", "demotePicked").replace("{n}", String(picked.size))}</Text>
                {onDemoteMany ? (
                  <ScaButton Icon={FolderInput} label={demoting ? t("sca", "demoting") : t("sca", "demoteShort")} busy={demoting} onPress={() => void confirmDemote([...picked])} />
                ) : null}
                {onDeleteMany ? <ScaButton kind="danger" Icon={Trash2} label={t("sca", "deleteShort")} disabled={demoting} onPress={() => void confirmDelete([...picked])} /> : null}
              </>
            ) : null}
          </View>
        </View>
      ) : null}
      {share ? (
        <ShareContactSheet
          key={share.id}
          dossier={share}
          onClose={() => setShare(null)}
          onCopied={() => {
            setNotice(t("sca", "copiedInfo"));
            setTimeout(() => setNotice(null), 2000);
          }}
        />
      ) : null}
      {openPerson ? (
        <PersonContextMenu
          dossier={openPerson.item}
          busy={demoting}
          canDemote={Boolean(onDemoteMany)}
          canDelete={Boolean(onDeleteMany)}
          onClose={rowMenu.close}
          onPin={() => void pin.toggle(openPerson.item)}
          onShare={() => setShare(openPerson.item)}
          onDuplicate={() => duplicateOne(openPerson.item)}
          onSelectMany={onDemoteMany || onDeleteMany ? () => startSelect(openPerson.item) : undefined}
          onDemote={() => void confirmDemote([openPerson.item.id])}
          onDelete={() => void confirmDelete([openPerson.item.id])}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  toastRow: { position: "absolute", left: 16, right: 16, bottom: 80, alignItems: "center" },
  toast: { overflow: "hidden", borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 8, fontFamily: font.regular, fontSize: 14, color: tw.white },
  barRow: { position: "absolute", left: 0, right: 0, bottom: 12, alignItems: "center", paddingHorizontal: 16 },
  bar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.x2, borderWidth: 1, borderColor: tw.slate200, backgroundColor: tw.white, paddingHorizontal: 12, paddingVertical: 8, elevation: 8, shadowColor: tw.slate900, shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } },
  picked: { paddingHorizontal: 4, fontFamily: font.semibold, fontSize: 14, color: tw.slate800, fontVariant: ["tabular-nums"] },
});
