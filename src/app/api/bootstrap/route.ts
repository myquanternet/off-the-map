import { bootstrap } from "@/lib/game-service";
import { handle, playerFromRequest } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handle(request, async () => bootstrap(await playerFromRequest(request)));
}
