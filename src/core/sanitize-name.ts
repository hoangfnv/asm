/** Safe single path segment from a logical setting name. */
export function sanitizeName(name: string): string {
  const s = name
    .trim()
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!s) return "_";
  return s.slice(0, 120);
}
