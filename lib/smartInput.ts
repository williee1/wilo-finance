/**
 * WILO "smart input": turns a short sentence into a transaction draft,
 * without any paid AI. Works in Indonesian and English.
 *   "kopi susu 25rb gopay"            -> expense 25.000, Food & Drinks, GoPay, today
 *   "gaji 5,5jt masuk bca kemarin"    -> income 5.500.000, Salary, Bank BCA, yesterday
 *   "transfer 200rb dari bca ke gopay"-> transfer BCA -> GoPay
 */
import type { Account, Category, Kind, Tx } from "./types";
import { today, ymd } from "./format";

export type Draft = {
  mode: Kind | "transfer";
  amount: number;
  title: string;
  account_id: string;
  to_account_id: string;
  category_id: string;
  date: string;
  found: { amount: boolean; account: boolean; category: boolean; date: boolean; kind: boolean };
};

/* ---------------- keyword knowledge (matched against default category names) ---------------- */
// Keys are the stored (Indonesian) default category names; values are words that point to them.
const CATEGORY_WORDS: Record<string, string[]> = {
  "Makanan & Minuman": ["makan", "makanan", "minum", "minuman", "kopi", "coffee", "ngopi", "teh", "boba", "jajan", "snack", "sarapan", "breakfast", "lunch", "dinner", "siang", "malam", "nasi", "bakso", "mie", "soto", "sate", "ayam", "resto", "restoran", "cafe", "kafe", "warung", "warteg", "gofood", "grabfood", "shopeefood", "starbucks", "kfc", "mcd", "mcdonald", "pizza", "burger", "roti", "bakery", "es", "latte", "food", "drink", "drinks", "meal", "groceries-food"],
  "Transportasi": ["grab", "gojek", "goride", "gocar", "grabcar", "grabbike", "maxim", "ojek", "ojol", "taksi", "taxi", "bensin", "pertalite", "pertamax", "solar", "fuel", "gas", "parkir", "parking", "tol", "toll", "kereta", "krl", "mrt", "lrt", "busway", "transjakarta", "bus", "pesawat", "tiket", "flight", "uber", "transport", "angkot", "kapal", "boat", "fastboat", "service", "servis", "bengkel"],
  "Tempat Tinggal": ["kos", "kost", "sewa", "kontrakan", "rent", "rumah", "apartemen", "apartment", "villa", "cicilan rumah", "kpr"],
  "Belanja": ["belanja", "shopping", "shopee", "tokopedia", "tokped", "lazada", "blibli", "tiktok shop", "indomaret", "alfamart", "superindo", "hypermart", "supermarket", "pasar", "baju", "celana", "sepatu", "tas", "skincare", "makeup", "groceries", "sabun", "sampo", "kebutuhan", "ikea", "uniqlo"],
  "Kesehatan": ["obat", "dokter", "apotek", "apotik", "klinik", "rumah sakit", "rs", "vitamin", "medical", "doctor", "pharmacy", "medicine", "gigi", "dental", "periksa", "lab", "asuransi kesehatan"],
  "Hiburan": ["nonton", "bioskop", "cinema", "movie", "film", "netflix", "spotify", "youtube premium", "disney", "game", "games", "steam", "konser", "concert", "karaoke", "liburan", "holiday", "jalan-jalan", "hiburan", "hangout", "bar", "club", "museum", "tiket konser"],
  "Tagihan": ["listrik", "pln", "token", "air", "pdam", "internet", "wifi", "indihome", "biznet", "pulsa", "paket data", "kuota", "bpjs", "tagihan", "bill", "bills", "electricity", "water", "phone", "langganan", "subscription", "iuran", "asuransi", "cicilan", "kartu kredit"],
  "Pendidikan": ["kursus", "course", "kuliah", "sekolah", "buku", "book", "books", "udemy", "kelas", "class", "spp", "pendidikan", "education"],
  "Gaji": ["gaji", "gajian", "salary", "payroll", "upah", "wage", "wages"],
  "Bonus": ["bonus", "thr", "insentif", "incentive", "komisi", "commission", "cashback", "hadiah", "gift", "angpao"],
  "Freelance": ["freelance", "project", "proyek", "fee", "klien", "client", "jasa", "endorse", "endorsement", "invoice", "honor"],
};

const INCOME_WORDS = ["gaji", "gajian", "salary", "terima", "diterima", "dapat", "dapet", "masuk", "pemasukan", "income", "received", "receive", "refund", "cashback", "bonus", "thr", "dibayar", "paid me", "payroll", "pendapatan", "earned", "jual", "sold", "komisi", "honor", "fee"];
const EXPENSE_WORDS = ["beli", "bayar", "buy", "bought", "pay", "paid", "spent", "keluar", "pengeluaran", "expense", "jajan", "belanja"];
const TRANSFER_WORDS = ["transfer", "tf", "pindah", "pindahkan", "move", "isi saldo", "top up", "topup", "top-up", "tarik tunai", "tarik", "withdraw", "setor", "nabung ke"];

const FILLER = new Set(["pakai", "pake", "pakai", "via", "dari", "ke", "dengan", "pakai", "using", "with", "from", "to", "on", "at", "di", "untuk", "buat", "for", "rp", "idr", "rupiah", "seharga", "sebesar", "total", "harga", "the", "a", "an", "and", "dan", "yg", "yang", "tadi", "masuk", "keluar", "bayar", "beli", "pay", "paid", "buy", "bought", "spent", "transfer", "tf", "lewat"]);

/* ---------------- helpers ---------------- */
const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
const words = (s: string) => norm(s).replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(Boolean);
const hasPhrase = (text: string, phrase: string) => new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(text);

/** Parse money like 25rb, 25 ribu, 25k, 1,5jt, 1.5 juta, 2m, Rp 25.000, 25000, 1.250.000 */
export function findAmount(raw: string): { value: number; match: string } | null {
  const text = norm(raw);
  const re = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|rbu|jt|juta|m|mio|million|mil|thousand)?(?![a-z0-9])/g;
  let best: { value: number; match: string } | null = null;
  for (const m of text.matchAll(re)) {
    const numStr = m[1];
    const unit = m[2] || "";
    const hasRp = /^rp/.test(m[0]);
    let n: number;
    if (unit) {
      n = Number(numStr.replace(",", ".").replace(/\.(?=\d{3}(\D|$))/g, "")) || 0;
      if (/^(rb|ribu|k|rbu|thousand)$/.test(unit)) n *= 1000;
      else n *= 1000000;
    } else {
      // "25.000" or "1.250.000" are thousands separators; "25000" plain
      const digits = /^\d{1,3}([.,]\d{3})+$/.test(numStr) ? numStr.replace(/[.,]/g, "") : numStr.replace(",", ".");
      n = Number(digits) || 0;
      // a lone small number without unit or Rp is probably not money (e.g. "2 hari lalu", "tgl 15")
      if (!hasRp && n < 1000) continue;
    }
    n = Math.round(n);
    if (n <= 0) continue;
    if (!best || n > best.value) best = { value: n, match: m[0].trim() };
  }
  return best;
}

const MONTHS: Record<string, number> = { jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, agustus: 8, aug: 8, august: 8, sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12, december: 12 };

export function findDate(raw: string, base = new Date()): { date: string; match: string } | null {
  const t = norm(raw);
  const shift = (days: number) => { const d = new Date(base); d.setDate(d.getDate() + days); return ymd(d); };
  if (/(^|\s)(kemarin lusa|2 hari (yang )?lalu|two days ago)(\s|$)/.test(t)) return { date: shift(-2), match: "" };
  if (/(^|\s)(kemarin|kmrn|kmarin|yesterday)(\s|$)/.test(t)) return { date: shift(-1), match: "" };
  if (/(^|\s)(hari ini|today|tadi|barusan)(\s|$)/.test(t)) return { date: shift(0), match: "" };
  const ago = t.match(/(\d+)\s*(hari|days?)\s*(yang\s*)?(lalu|ago)/);
  if (ago) return { date: shift(-Number(ago[1])), match: ago[0] };
  const dm = t.match(/(?:tgl|tanggal|date)?\s*(\d{1,2})\s+([a-z]{3,9})\b/);
  if (dm && MONTHS[dm[2]]) {
    const d = new Date(base.getFullYear(), MONTHS[dm[2]] - 1, Number(dm[1]), 12);
    if (d > base) d.setFullYear(d.getFullYear() - 1);
    return { date: ymd(d), match: dm[0] };
  }
  const slash = t.match(/(?:^|\s)(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?=\s|$)/);
  if (slash) {
    const y = slash[3] ? (slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3])) : base.getFullYear();
    const d = new Date(y, Number(slash[2]) - 1, Number(slash[1]), 12);
    if (!isNaN(d.getTime())) return { date: ymd(d), match: slash[0].trim() };
  }
  const tgl = t.match(/(?:tgl|tanggal)\s*(\d{1,2})/);
  if (tgl) {
    const d = new Date(base.getFullYear(), base.getMonth(), Number(tgl[1]), 12);
    if (d > base) d.setMonth(d.getMonth() - 1);
    return { date: ymd(d), match: tgl[0] };
  }
  return null;
}

/** Which of the user's accounts are mentioned, in order of appearance */
function findAccounts(raw: string, accounts: Account[]) {
  const t = norm(raw);
  const hits: { id: string; at: number; len: number }[] = [];
  for (const a of accounts) {
    const name = norm(a.name);
    const keys = new Set<string>([name, ...words(a.name).filter((w) => w.length >= 3 && !["bank", "akun", "rekening", "account", "wallet", "dompet"].includes(w))]);
    if (a.account_type === "cash") ["cash", "tunai", "uang tunai", "dompet"].forEach((k) => keys.add(k));
    for (const k of keys) {
      const re = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
      const m = re.exec(t);
      if (m) { hits.push({ id: a.id, at: m.index, len: k.length }); break; }
    }
  }
  return hits.sort((x, y) => x.at - y.at);
}

/** Learn from history: words in past titles -> category they were filed under */
export function learnFromHistory(txs: Tx[]) {
  const map = new Map<string, Map<string, number>>();
  for (const x of txs.slice(0, 1500)) {
    for (const w of words(x.title)) {
      if (w.length < 3 || FILLER.has(w) || /^\d+$/.test(w)) continue;
      const m = map.get(w) || new Map<string, number>();
      m.set(x.category_id, (m.get(x.category_id) || 0) + 1);
      map.set(w, m);
    }
  }
  return map;
}
export type History = ReturnType<typeof learnFromHistory>;

/** Best category for some text: the user's own history first, then built-in keywords */
export function guessCategory(text: string, kind: Kind, categories: Category[], history?: History): string {
  const pool = categories.filter((c) => c.kind === kind);
  if (!pool.length) return "";
  const ws = words(text);
  if (history) {
    const score = new Map<string, number>();
    for (const w of ws) {
      const m = history.get(w);
      if (!m) continue;
      for (const [cat, n] of m) if (pool.some((c) => c.id === cat)) score.set(cat, (score.get(cat) || 0) + n);
    }
    const top = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) return top[0];
  }
  const t = norm(text);
  // a category named in the text itself ("kategori hiburan", "kopi" -> custom "Kopi" category)
  for (const c of pool) if (c.name.length >= 3 && hasPhrase(t, norm(c.name))) return c.id;
  let best = ""; let bestScore = 0;
  for (const [catName, keys] of Object.entries(CATEGORY_WORDS)) {
    const c = pool.find((x) => norm(x.name) === norm(catName));
    if (!c) continue;
    let s = 0;
    for (const k of keys) if (hasPhrase(t, k)) s += k.length > 4 ? 2 : 1;
    if (s > bestScore) { bestScore = s; best = c.id; }
  }
  if (best) return best;
  if (kind === "expense") return pool.find((c) => /^(lainnya|other)$/i.test(c.name))?.id || "";
  return "";
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function parseSmart(input: string, accounts: Account[], categories: Category[], history?: History, base = new Date()): Draft {
  const text = norm(input);
  const amount = findAmount(input);
  const date = findDate(input, base);
  const accHits = findAccounts(input, accounts);

  // kind
  const isTransfer = TRANSFER_WORDS.some((w) => hasPhrase(text, w)) && (accHits.length >= 2 || /top ?-?up|isi saldo|tarik/.test(text));
  let mode: Draft["mode"] = "expense";
  let kindFound = false;
  if (isTransfer && accounts.length >= 2) { mode = "transfer"; kindFound = true; }
  else if (INCOME_WORDS.some((w) => hasPhrase(text, w))) {
    const expenseHit = EXPENSE_WORDS.some((w) => hasPhrase(text, w));
    const incomeCat = categories.some((c) => c.kind === "income" && guessCategory(input, "income", categories) === c.id);
    if (!expenseHit || incomeCat) { mode = "income"; kindFound = true; }
  }
  if (!kindFound && EXPENSE_WORDS.some((w) => hasPhrase(text, w))) kindFound = true;
  // "freelance desain 1,2jt" / "project fee 3jt": an income category is named and nothing says it was spent
  if (!kindFound && mode === "expense") {
    const incomeCat = guessCategory(input, "income", categories);
    const expenseCat = guessCategory(input, "expense", categories);
    const otherId = categories.find((c) => c.kind === "expense" && /^(lainnya|other)$/i.test(c.name))?.id;
    if (incomeCat && (!expenseCat || expenseCat === otherId)) { mode = "income"; kindFound = true; }
  }

  // accounts
  let account_id = accHits[0]?.id || "";
  let to_account_id = "";
  if (mode === "transfer") {
    const fromIdx = text.search(/(^|\s)(dari|from)\s/);
    const toIdx = text.search(/(^|\s)(ke|to|into)\s/);
    if (accHits.length >= 2) {
      // "ke X dari Y" order
      if (fromIdx > -1 && toIdx > -1 && toIdx < fromIdx) { account_id = accHits[1].id; to_account_id = accHits[0].id; }
      else { account_id = accHits[0].id; to_account_id = accHits[1].id; }
    } else if (accHits.length === 1) {
      // "top up gopay 100rb" -> to = gopay, from = first bank
      const mentioned = accHits[0].id;
      const isTopup = /top ?-?up|isi saldo/.test(text) || toIdx > -1;
      if (isTopup) { to_account_id = mentioned; account_id = (accounts.find((a) => a.account_type === "bank" && a.id !== mentioned) || accounts.find((a) => a.id !== mentioned))?.id || ""; }
      else { account_id = mentioned; to_account_id = accounts.find((a) => a.account_type === "cash" && a.id !== mentioned)?.id || accounts.find((a) => a.id !== mentioned)?.id || ""; }
    }
  }

  // title: what's left after removing amount, accounts, dates and filler words
  let rest = " " + text + " ";
  if (amount) rest = rest.replace(amount.match, " ");
  if (date?.match) rest = rest.replace(date.match, " ");
  rest = rest.replace(/(^|\s)(kemarin lusa|kemarin|kmrn|yesterday|hari ini|today|barusan|\d+\s*(hari|days?)\s*(yang\s*)?(lalu|ago))(?=\s|$)/g, " ");
  for (const a of accounts) {
    for (const k of [norm(a.name), ...words(a.name)]) if (k.length >= 3) rest = rest.replace(new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[^a-z0-9]|$)`, "g"), " ");
  }
  rest = rest.replace(/(^|\s)(cash|tunai)(?=\s|$)/g, " ");
  const titleWords = rest.split(/\s+/).filter((w) => w && !FILLER.has(w) && !/^[\d.,]+$/.test(w));
  const title = cap(titleWords.join(" ").replace(/\s+/g, " ").trim());

  const category_id = mode === "transfer" ? "" : guessCategory(title || input, mode, categories, history) || guessCategory(input, mode, categories, history);

  return {
    mode, amount: amount?.value || 0, title, account_id, to_account_id, category_id,
    date: date?.date || today(),
    found: { amount: !!amount, account: !!accHits.length, category: !!category_id, date: !!date, kind: kindFound },
  };
}
