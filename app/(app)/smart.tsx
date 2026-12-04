import { useRouter } from "expo-router";
import { useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { deleteContacts } from "@/lib/sca/client/deleteContacts";
import { demoteToSource } from "@/lib/sca/client/demoteToSource";
import { PeopleList } from "@/components/sca/PeopleList";

/**
 * Web `/sca`, list phase (`ScaWorkspace`). Adding a person and AI add arrive with T6.2–T6.4; until those screens
 * exist their controls are not shown.
 */
export default function PeopleScreen() {
  const router = useRouter();
  const list = useScaDossierList();
  return (
    <PeopleList
      dossiers={list.data ?? []}
      loading={list.isLoading}
      error={list.isError}
      onOpen={(dossier) => router.push(`/sca/${dossier.id}`)}
      onRetry={() => void list.refetch()}
      onDemoteMany={async (ids) => {
        await demoteToSource(ids);
        await list.refetch();
      }}
      onDeleteMany={async (ids) => {
        await deleteContacts(ids);
        await list.refetch();
      }}
    />
  );
}
