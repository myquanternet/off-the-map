import { registerPlayer } from "@/lib/auth";
import { handle, readJson, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const body = await readJson(request);
      return registerPlayer(str(body.name));
    },
    { limitKey: "register", limit: 10 },
  );
}
