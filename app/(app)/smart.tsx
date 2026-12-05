import { useRouter } from "expo-router";
import { useScaDossierList } from "@/hooks/sca/useScaDossierList";
import { deleteContacts } from "@/lib/sca/client/deleteContacts";
import { demoteToSource } from "@/lib/sca/client/demoteToSource";
import { SCA_SOURCES_SCREEN } from "@/lib/sca/features";
import { PeopleList } from "@/components/sca/PeopleList";

/** Web `/sca`, list phase (`ScaWorkspace`): "+" opens Thêm Contact, "AI thêm nhanh" opens Smart Input. */
export default function PeopleScreen() {
  const router = useRouter();
  const list = useScaDossierList();
  return (
    <PeopleList
      dossiers={list.data ?? []}
      loading={list.isLoading}
      error={list.isError}
      onOpen={(dossier) => router.push(`/sca/${dossier.id}`)}
      onAddPerson={() => router.push("/add")}
      onAiAdd={() => router.push("/smart-input")}
      onRetry={() => void list.refetch()}
      onDemoteMany={
        SCA_SOURCES_SCREEN
          ? async (ids) => {
              await demoteToSource(ids);
              await list.refetch();
            }
          : undefined
      }
      onDeleteMany={async (ids) => {
        await deleteContacts(ids);
        await list.refetch();
      }}
    />
  );
}
