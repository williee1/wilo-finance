import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";

export const isProduction = () => process.env.MIDTRANS_IS_PRODUCTION === "true";
export const snapBase = () => (isProduction() ? "https://app.midtrans.com" : "https://app.sandbox.midtrans.com");
export const apiBase = () => (isProduction() ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com");
export const serverKey = () => process.env.MIDTRANS_SERVER_KEY || "";
export const clientKey = () => process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || process.env.MIDTRANS_CLIENT_KEY || "";
export const authHeader = () => "Basic " + Buffer.from(serverKey() + ":").toString("base64");

/** SHA512(order_id + status_code + gross_amount + server_key), as Midtrans documents it */
export const signatureOf = (orderId: string, statusCode: string, grossAmount: string) =>
  createHash("sha512").update(orderId + statusCode + grossAmount + serverKey()).digest("hex");

/** Supabase client acting as the signed-in user (RLS applies) or as anon */
export function supabaseAs(accessToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined,
  });
}

/** Midtrans transaction_status -> WILO payment status */
export function mapStatus(transactionStatus: string, fraudStatus?: string): "paid" | "failed" | "expired" | "pending" {
  if (transactionStatus === "settlement") return "paid";
  if (transactionStatus === "capture") return !fraudStatus || fraudStatus === "accept" ? "paid" : "pending";
  if (["deny", "cancel", "failure"].includes(transactionStatus)) return "failed";
  if (transactionStatus === "expire") return "expired";
  return "pending";
}
