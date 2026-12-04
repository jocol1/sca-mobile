import type { ScaNameCandidate, ScaNameResolution } from "../../_shared/sca/vendor/agentTypes.ts";
import type { ScaDirectoryRow } from "./directoryRepo.ts";

function normalizeName(raw: string): string {
  return raw.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();
}

function toCandidate(row: ScaDirectoryRow): ScaNameCandidate {
  return {
    source: row.source,
    source_ref: row.source_ref,
    full_name: row.full_name,
    job_title: row.job_title,
    company: row.company,
  };
}

export function pickNameMatches(rows: ScaDirectoryRow[], query: string): ScaNameResolution {
  const q = normalizeName(query);
  if (!q) return { status: "not_found", query };
  const exact = rows.filter((r) => normalizeName(r.full_name) === q);
  if (exact.length === 1) {
    const row = exact[0]!;
    return { status: "resolved", source: row.source, source_ref: row.source_ref, full_name: row.full_name };
  }
  if (exact.length > 1) {
    return { status: "ambiguous", query, candidates: exact.map(toCandidate) };
  }
  const fuzzy = rows.filter((r) => {
    const n = normalizeName(r.full_name);
    return n.includes(q) || q.includes(n);
  });
  if (fuzzy.length === 1) {
    const row = fuzzy[0]!;
    return { status: "resolved", source: row.source, source_ref: row.source_ref, full_name: row.full_name };
  }
  if (fuzzy.length > 1) {
    return { status: "ambiguous", query, candidates: fuzzy.slice(0, 8).map(toCandidate) };
  }
  return { status: "not_found", query };
}
