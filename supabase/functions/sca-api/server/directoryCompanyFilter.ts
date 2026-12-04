/** Split HR-style `company_display` ("Thịnh Nguyên, Mekong, A8 Studio"). */
export function splitDirectoryCompanyTokens(display: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of display.split(/[,;]+/)) {
    const name = part.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export type DirectoryCompanyFacetItem = { value: string; count: number; label?: string };

/** Merge concatenated facet rows so "A8 Studio" is one chip, not a joined label. */
export function mergeCompanyFacetItems(items: DirectoryCompanyFacetItem[]): DirectoryCompanyFacetItem[] {
  const counts = new Map<string, DirectoryCompanyFacetItem>();
  for (const item of items) {
    const tokens = splitDirectoryCompanyTokens(item.value);
    const names = tokens.length > 0 ? tokens : item.value.trim() ? [item.value.trim()] : [];
    for (const name of names) {
      const key = name.toLowerCase();
      const prev = counts.get(key);
      if (prev) prev.count += item.count;
      else counts.set(key, item.label ? { value: name, count: item.count, label: item.label } : { value: name, count: item.count });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)).slice(0, 40);
}

/**
 * PostgREST `or=` so one company name matches a comma/semicolon list
 * (e.g. "A8 Studio" in "Thịnh Nguyên, Mekong, A8 Studio").
 */
export function directoryCompanyOrFilter(company: string): string | null {
  const name = company.replace(/["\\]/g, "").trim();
  if (!name) return null;
  const like = name.replace(/[%_]/g, (ch) => `\\${ch}`);
  return [
    `company.eq."${name}"`,
    `company.ilike."${like},%"`,
    `company.ilike."${like};%"`,
    `company.ilike."%, ${like}"`,
    `company.ilike."%,${like}"`,
    `company.ilike."%; ${like}"`,
    `company.ilike."%;${like}"`,
    `company.ilike."%, ${like},%"`,
    `company.ilike."%,${like},%"`,
    `company.ilike."%; ${like};%"`,
    `company.ilike."%;${like};%"`,
  ].join(",");
}
