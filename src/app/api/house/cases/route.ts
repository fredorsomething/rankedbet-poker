import { bad, body, handle, ok } from "@/lib/api";
import { requireProfile, requireUser } from "@/lib/auth";
import { openCase } from "@/lib/house/rounds";

const HEX64 = /^[0-9a-f]{64}$/;

/** Open a case with free chips: { case, hash, clientSeed }. */
export const POST = handle(async (req: Request) => {
  const u = requireProfile(await requireUser(req));
  const b = await body<{ case: string; hash: string; clientSeed: string }>(req);
  if (!HEX64.test(String(b.hash)) || !HEX64.test(String(b.clientSeed))) throw bad("Expected 64 hex characters");
  return ok(await openCase(u.id, String(b.case), { hash: b.hash, clientSeed: b.clientSeed }));
});
