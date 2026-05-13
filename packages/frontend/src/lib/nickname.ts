/** Mirrors server validation from architecture.md / AGENTS.md */
export const NICKNAME_REGEX = /^[a-zA-Z0-9_-]{2,16}$/;

export function validateNickname(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!NICKNAME_REGEX.test(trimmed)) {
    return "Use 2–16 characters: letters, digits, underscore, or hyphen.";
  }
  return undefined;
}
