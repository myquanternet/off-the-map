import { playAnswer } from "@/lib/game-service";
import { handle, readJson, requirePlayer, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const player = await requirePlayer(request);
      const body = await readJson(request);
      return playAnswer({
        player,
        questionId: str(body.questionId),
        answerRaw: str(body.answer),
        useJoker: Boolean(body.useJoker),
        inviteToken: str(body.inviteToken) || null,
      });
    },
    { auth: true, limitKey: "answer", limit: 20 },
  );
}
