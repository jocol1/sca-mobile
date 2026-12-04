import { useQuery } from "@tanstack/react-query";
import { dossierIdsOf, isContactMeeting, withContactLinks } from "@/lib/sca/vendor/contactMeetings";
import { supabase } from "@/lib/supabase";

export const CONTACT_MEETINGS_KEY = ["sca", "contact-meetings"] as const;
export { contactPathOf, dossierIdOf, dossierIdsOf } from "@/lib/sca/vendor/contactMeetings";

/** Same shape as the CRM calendar row the web reads; here the rows live in `sca_meetings` (owner-only RLS). */
export type ContactMeetingEvent = {
  id: string;
  title: string;
  description: string;
  location: string | null;
  start_time: string;
  end_time: string | null;
};

async function loadMeetings(from: Date, to: Date): Promise<ContactMeetingEvent[]> {
  const { data, error } = await supabase
    .from("sca_meetings")
    .select("id, dossier_id, title, notes, location, starts_at, ends_at")
    .gte("starts_at", from.toISOString())
    .lte("starts_at", to.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const notes = String(row.notes ?? "");
    const ids = dossierIdsOf({ description: notes });
    if (row.dossier_id && !ids.includes(row.dossier_id)) ids.unshift(row.dossier_id);
    return {
      id: row.id,
      title: row.title,
      description: withContactLinks(notes, ids),
      location: row.location || null,
      start_time: row.starts_at,
      end_time: row.ends_at,
    };
  });
}

export function useContactMeetings(from: Date, to: Date) {
  return useQuery({
    queryKey: [...CONTACT_MEETINGS_KEY, from.toISOString(), to.toISOString()],
    queryFn: async () => {
      return (await loadMeetings(from, to)).filter(isContactMeeting);
    },
    staleTime: 60_000,
  });
}
