export const verdictKinds = ["understood", "partly", "not", "not_asked"] as const;

export type VerdictKind = (typeof verdictKinds)[number];
