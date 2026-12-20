import { handle, ok } from "@/lib/api";
import { reserves } from "@/lib/payments";

export const GET = handle(async () => ok(await reserves()));
