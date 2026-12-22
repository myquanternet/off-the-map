import { cancelInvite, claimInvite, createInvite, findInviteByToken, inviteCopy } from "@/lib/game-service";
import { handle, readJson, requirePlayer, str } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeOrigin(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
  } catch {
    return "";
  }
  return "";
}

export async function POST(request: Request) {
  return handle(
    request,
    async () => {
      const player = await requirePlayer(request);
      const body = await readJson(request);
      const action = str(body.action) || "create";
      if (action === "cancel") {
        await cancelInvite(player, str(body.inviteId));
        return { ok: true };
      }
      if (action === "claim") {
        const invite = await claimInvite(player, str(body.token));
        return { invite };
      }
      if (action === "copy") {
        const invite = await findInviteByToken(str(body.token));
        if (!invite) throw Object.assign(new Error("ההזמנה לא נמצאה"), { status: 404 });
        return inviteCopy(invite, safeOrigin(str(body.origin)));
      }
      const invite = await createInvite(player, str(body.questionId));
      return { invite };
    },
    { auth: true, limitKey: "invite", limit: 20 },
  );
}
