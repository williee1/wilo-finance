import { NextResponse } from "next/server";
import { authHeader, clientKey, isProduction, serverKey, snapBase, supabaseAs } from "@/lib/server/midtrans";
import { PREMIUM_PRICE } from "@/lib/premium";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Start a WILO Premium payment: records a pending payment and returns a Midtrans Snap token. */
export async function POST(req: Request) {
  if (!serverKey() || !clientKey()) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sb = supabaseAs(token);
  const { data: userData, error: userError } = await sb.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const months = [1, 3, 12].includes(Number(body?.months)) ? Number(body.months) : 1;
  const amount = PREMIUM_PRICE * months;
  const orderId = `WILO-${Date.now().toString(36).toUpperCase()}-${user.id.slice(0, 6).toUpperCase()}`;

  const { error: insertError } = await sb.from("payments").insert({ user_id: user.id, order_id: orderId, amount, months, status: "pending" });
  if (insertError) return NextResponse.json({ error: "db_error" }, { status: 500 });

  const origin = req.headers.get("origin") || new URL(req.url).origin;
  const res = await fetch(`${snapBase()}/snap/v1/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: authHeader() },
    body: JSON.stringify({
      transaction_details: { order_id: orderId, gross_amount: amount },
      item_details: [{ id: `premium-${months}m`, price: amount, quantity: 1, name: `WILO Premium ${months} bulan` }],
      customer_details: { email: user.email, first_name: (user.user_metadata?.display_name as string) || undefined },
      callbacks: { finish: `${origin}/?payment=finish` },
    }),
  });
  const snap = await res.json().catch(() => ({}));
  if (!res.ok || !snap.token) return NextResponse.json({ error: "midtrans_error", detail: snap?.error_messages || null }, { status: 502 });

  return NextResponse.json({ token: snap.token, redirect_url: snap.redirect_url, client_key: clientKey(), is_production: isProduction(), order_id: orderId });
}
