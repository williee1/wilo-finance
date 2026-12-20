import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { apiBase, authHeader, mapStatus, serverKey, signatureOf, supabaseAs } from "@/lib/server/midtrans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Midtrans payment notification (set this URL in the Midtrans dashboard). */
export async function POST(req: Request) {
  const secret = process.env.WILO_WEBHOOK_SECRET;
  if (!serverKey() || !secret) return NextResponse.json({ ok: false }, { status: 503 });

  const n = await req.json().catch(() => null);
  if (!n?.order_id || !n?.signature_key) return NextResponse.json({ ok: false }, { status: 400 });

  // 1) the notification must carry Midtrans' signature
  const expected = signatureOf(String(n.order_id), String(n.status_code), String(n.gross_amount));
  const a = Buffer.from(expected), b = Buffer.from(String(n.signature_key));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ ok: false }, { status: 403 });

  // 2) double-check the status straight from Midtrans
  const res = await fetch(`${apiBase()}/v2/${encodeURIComponent(n.order_id)}/status`, { headers: { Accept: "application/json", Authorization: authHeader() } });
  const st = await res.json().catch(() => null);
  if (!res.ok || !st?.transaction_status) return NextResponse.json({ ok: false }, { status: 502 });

  const status = mapStatus(st.transaction_status, st.fraud_status);
  const { data, error } = await supabaseAs().rpc("confirm_payment", {
    p_order_id: String(n.order_id), p_secret: secret, p_status: status, p_amount: Number(st.gross_amount),
  });
  if (error) return NextResponse.json({ ok: false }, { status: 500 });
  return NextResponse.json({ ok: true, result: data });
}
