/** First heading or first non-empty line of markdown-ish text. */
export function describeFromMarkdown(body: string): string {
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    const heading = t.match(/^#{1,6}\s+(.+)$/);
    if (heading) return heading[1].trim().slice(0, 500);
    return t.slice(0, 500);
  }
  return "";
}
