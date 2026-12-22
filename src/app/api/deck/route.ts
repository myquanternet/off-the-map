import { takeDeckCard } from "@/lib/game-service";
import { handle, readJson, requirePlayer, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const player = await requirePlayer(request);
      const body = await readJson(request);
      return takeDeckCard({
        player,
        questionId: str(body.questionId),
        predictionId: str(body.predictionId),
      });
    },
    { auth: true, limitKey: "deck", limit: 12 },
  );
}
