import { jsonError, noStore, playerFromRequest, rateLimit, requirePlayer } from "./auth";

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object") return {};
    return body as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function handle(
  request: Request,
  fn: () => Promise<unknown>,
  opts: { auth?: boolean; limitKey?: string; limit?: number } = {},
): Promise<Response> {
  try {
    if (opts.auth) {
      const player = await requirePlayer(request);
      if (opts.limitKey) {
        await rateLimit(`${opts.limitKey}:${player.id}`, opts.limit ?? 20, 60_000);
      }
    } else if (opts.limitKey) {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      await rateLimit(`${opts.limitKey}:${ip}`, opts.limit ?? 30, 60_000);
    }
    const data = await fn();
    return Response.json(data, { headers: noStore() });
  } catch (error) {
    return jsonError(error);
  }
}

export { playerFromRequest, requirePlayer };
