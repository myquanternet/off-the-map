import { createHash, randomBytes, randomUUID } from "node:crypto";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newId(): string {
  return randomUUID();
}

export function newToken(): string {
  return randomBytes(24).toString("hex");
}
