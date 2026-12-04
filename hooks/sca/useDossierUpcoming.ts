import { useMemo } from "react";
import { useContactMeetings } from "./useContactMeetings";
import { upcomingForDossier } from "@/lib/sca/core/upcomingMeetings";

/** Contact-calendar events for this dossier from today through the next six months. */
export function useDossierUpcoming(dossierId: string | undefined) {
  const range = useMemo(() => {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setMonth(to.getMonth() + 6);
    return { from, to };
  }, []);
  const query = useContactMeetings(range.from, range.to);
  const events = useMemo(
    () => (dossierId && query.data ? upcomingForDossier(query.data, dossierId) : []),
    [dossierId, query.data],
  );
  return { events, isLoading: query.isLoading };
}
