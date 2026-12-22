import { disputeAnswer } from "@/lib/game-service";
import { handle, readJson, requirePlayer, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const player = await requirePlayer(request);
      const body = await readJson(request);
      return disputeAnswer({
        player,
        questionId: str(body.questionId),
        answerRaw: str(body.answer),
      });
    },
    { auth: true, limitKey: "dispute", limit: 12 },
  );
}
