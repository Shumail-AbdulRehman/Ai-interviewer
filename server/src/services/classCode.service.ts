import { createHash, randomBytes } from "node:crypto";

export function createJoinCode() {
  return randomBytes(18).toString("base64url");
}

export function hashJoinCode(code: string) {
  return createHash("sha256").update(code.trim()).digest("hex");
}

export function joinCodeLast4(code: string) {
  return code.slice(-4);
}
