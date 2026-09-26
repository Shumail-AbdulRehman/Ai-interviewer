export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value.startsWith("/login") || value.startsWith("/signup") || value.startsWith("/auth/") || value.startsWith("/onboarding")) return "/";
  return value;
}
