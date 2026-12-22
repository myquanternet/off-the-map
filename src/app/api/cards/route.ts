import { removeCard, undoRemove } from "@/lib/game-service";
import { handle, readJson, requirePlayer, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const player = await requirePlayer(request);
      const body = await readJson(request);
      const cardId = str(body.cardId);
      if (str(body.action) === "undo") {
        await undoRemove(player, cardId);
        return { ok: true };
      }
      return removeCard(player, cardId);
    },
    { auth: true, limitKey: "cards", limit: 20 },
  );
}
