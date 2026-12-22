import { MAX_NAME_LENGTH } from "./config";
import { hashToken, newId, newToken } from "./ids";
import { mutateState, readState } from "./store";
import { sanitizePlayerText } from "./text";
import type { Player } from "./types";

const COLORS = [
  "#e85d4c",
  "#f0b429",
  "#3cb371",
  "#4c8bf5",
  "#c77dff",
  "#ff8fab",
  "#2ec4b6",
  "#f4a261",
  "#90be6d",
  "#577590",
];

export { hashToken, newId, newToken };

export async function registerPlayer(nameRaw: string): Promise<Player & { token: string }> {
  const name = sanitizePlayerText(nameRaw, MAX_NAME_LENGTH);
  if (name.length < 2) {
    throw Object.assign(new Error("צריך שם של לפחות שני תווים"), { status: 400 });
  }
  return mutateState((state) => {
    const color = COLORS[state.players.length % COLORS.length];
    const id = newId();
    const token = newToken();
    state.players.push({
      id,
      name,
      color,
      tokenHash: hashToken(token),
      createdAt: new Date().toISOString(),
    });
    return { id, name, color, token };
  });
}

export async function playerFromRequest(request: Request): Promise<Player | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const state = await readState();
  const player = state.players.find((item) => item.tokenHash === hashToken(token));
  return player ? { id: player.id, name: player.name, color: player.color } : null;
}

export async function requirePlayer(request: Request): Promise<Player> {
  const player = await playerFromRequest(request);
  if (!player) {
    throw Object.assign(new Error("צריך להיכנס עם שם שחקן"), { status: 401 });
  }
  return player;
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<void> {
  await mutateState((state) => {
    const now = Date.now();
    const row = state.rateLimits.find((item) => item.key === key);
    if (!row) {
      state.rateLimits.push({ key, windowStart: new Date(now).toISOString(), count: 1 });
      return;
    }
    const start = new Date(row.windowStart).getTime();
    if (now - start > windowMs) {
      row.windowStart = new Date(now).toISOString();
      row.count = 1;
      return;
    }
    if (row.count >= limit) {
      throw Object.assign(new Error("יותר מדי בקשות. נסו שוב בעוד רגע."), { status: 429 });
    }
    row.count += 1;
  });
}

export function jsonError(error: unknown): Response {
  const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 500;
  const message = error instanceof Error ? error.message : "שגיאה";
  return Response.json({ error: message }, { status: status || 500, headers: noStore() });
}

export function noStore(): HeadersInit {
  return { "cache-control": "private, no-store" };
}
