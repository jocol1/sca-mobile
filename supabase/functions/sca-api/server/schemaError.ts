export function isMissingScaSchema(error: { code?: string } | null | undefined): boolean {
  const code = error?.code;
  return code === "42P01" || code === "42703" || code === "PGRST204" || code === "PGRST205";
}
