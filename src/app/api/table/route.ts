import { loadTable } from "@/lib/game-service";
import { handle, playerFromRequest } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handle(request, async () => {
    const url = new URL(request.url);
    return loadTable({
      player: await playerFromRequest(request),
      gameId: url.searchParams.get("gameId"),
      questionId: url.searchParams.get("questionId"),
    });
  });
}
