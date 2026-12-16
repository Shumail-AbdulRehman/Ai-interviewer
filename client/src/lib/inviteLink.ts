/** The code from a pasted invite link, or from the code alone. */
export function inviteCode(text: string): string | null {
  const value = text.trim();
  const fromLink = /(?:^|\/)join\/([^/?#\s]+)/i.exec(value)?.[1];
  const code = fromLink ?? (/^[\w-]{4,}$/.test(value) ? value : undefined);
  if (!code) return null;
  try {
    return decodeURIComponent(code);
  } catch {
    return null;
  }
}
