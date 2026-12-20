import { NextResponse } from "next/server";
import { clientKey, serverKey } from "@/lib/server/midtrans";

export const dynamic = "force-dynamic";

/** Public, non-secret switches for the client. */
export function GET() {
  return NextResponse.json({ midtrans: !!(serverKey() && clientKey()) });
}
