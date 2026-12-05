// Отзиви за продуктите — Умаревска Ябълка.
//
// Отзив се приема САМО от клиент с доставена поръчка, в която има този продукт. Клиентът доказва покупката
//   • с телефона, с който е поръчал (на страницата на продукта), или
//   • с личния линк от имейла след доставката / от собственика (orders.review_token — дълъг случаен код).
// Една поръчка дава право на един отзив за продукт; повторното изпращане го редактира и пак чака одобрение.
// Нищо не се публикува без одобрение от собственика (status = 'pending').
// Проверките по телефон са ограничени по брой (таблица review_attempts — пази само хеш на адреса),
// за да не може някой да пробва телефони един след друг.
//
// POST { action, ... }:
//   check  { product_id, phone | token }               → дали може, какво име да се покаже, вече написан отзив
//   submit { product_id, phone | token, rating, body, author, photo?, remove_photo? }
//                                                       → и код за отстъпка, ако собственикът е включил ваучерите
//                                                         (един на поръчка, за всеки отзив, независимо от оценката)
//   link   { order_id }        (само собственикът)     → личният линк за отзив към поръчката
//   invite {}                  (по график, веднъж на ден) → имейл с покана 2 дни след доставката
import { createClient } from "npm:@supabase/supabase-js@2";
import { esc as escH, h1, h2, kicker, layout, p as para, panel, small, stars, steps, textFooter, voucher, colors as K, fonts as F } from "../_shared/mail.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const SITE = "https://umarevska-yabalka.com/";
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("MAIL_FROM") || "Умаревска Ябълка <porachki@umarevska-yabalka.com>";
const REPLY_TO = Deno.env.get("MAIL_REPLY_TO") || "";
const PER_IP_HOUR = 10;          // проверки по телефон от един адрес за час
const ALL_HOUR = 150;            // общо за час — предпазител
const INVITE_AFTER_DAYS = 2;     // покана 2 дни след като поръчката е „Завършена“
const INVITE_UNTIL_DAYS = 20;    // по-стари не се канят
const OPT_OUT = Deno.env.get("MAIL_OPT_OUT") || "kaloyan2992@gmail.com";   // същият адрес като в Политиката за поверителност
/* ваучер за отзив: включва се/изключва и процентът се сменя от админ панела (site_settings → review_voucher) */
async function voucherSetting() {
  const { data } = await sb.from("site_settings").select("value").eq("key", "review_voucher").maybeSingle();
  const v = (data?.value ?? {}) as { enabled?: boolean; percent?: number };
  const pc = Math.round(Number(v.percent ?? 5));
  return { enabled: v.enabled !== false, percent: pc >= 1 && pc <= 90 ? pc : 5 };
}
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const okEmail = (e: unknown) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(String(e ?? ""));

class Bad extends Error {}
const bad = (m: string): never => { throw new Bad(m); };

// ---------------------------------------------------------------- помощни
/* 0888 123 456, +359 888 123 456, 00359888123456 → 0888123456 */
function normPhone(p: unknown) {
  let d = String(p ?? "").replace(/\D/g, "");
  if (d.startsWith("00359")) d = "0" + d.slice(5);
  else if (d.startsWith("359")) d = "0" + d.slice(3);
  else if (d.length === 9 && !d.startsWith("0")) d = "0" + d;
  return d;
}
const normName = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-zа-я0-9]+/gi, " ").trim();
/* „Мария Георгиева Петрова“ → „Мария Г.“ */
function shortName(full: unknown) {
  const w = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "Клиент";
  return cut(w[0], 40) + (w[1] ? " " + w[1][0].toUpperCase() + "." : "");
}
const nameOf = (p: any) => (p.category === "variety" ? "Ябълки " + p.name : p.name);
/* дали артикулът от поръчката е този продукт (по номера в кошницата или по името) */
function itemIs(i: any, p: any) {
  if (String(i?.id ?? "").includes(String(p.id))) return true;
  const n = normName(i?.name);
  return !!n && (n === normName(p.name) || n === normName(nameOf(p)));
}
function token() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sha(s: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(h.slice(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
}

async function isAdmin(req: Request) {
  const t = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!t || t.startsWith("sb_")) return false;
  const { data: u } = await sb.auth.getUser(t);
  const email = u?.user?.email ?? "";
  if (!email) return false;
  const { data } = await sb.from("admins").select("email").ilike("email", email).maybeSingle();
  return !!data;
}

/* ограничение на проверките по телефон */
async function throttle(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "?";
  const key = await sha("um-reviews|" + ip);
  const hour = new Date(Date.now() - 3600000).toISOString();
  const [{ count: mine }, { count: all }] = await Promise.all([
    sb.from("review_attempts").select("id", { count: "exact", head: true }).eq("ip", key).gte("at", hour),
    sb.from("review_attempts").select("id", { count: "exact", head: true }).gte("at", hour),
  ]);
  if ((mine ?? 0) >= PER_IP_HOUR || (all ?? 0) >= ALL_HOUR) bad("Твърде много опити. Опитайте отново след един час или ни се обадете на 089 679 9117.");
  await sb.from("review_attempts").insert({ ip: key });
}

async function product(id: unknown) {
  const pid = String(id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(pid)) bad("Непознат продукт.");
  const { data } = await sb.from("products").select("id, name, category").eq("id", pid).maybeSingle();
  if (!data) bad("Продуктът не е намерен.");
  return data!;
}

/* доставени ли са: статус „Завършена“ или куриерът е отчел доставка */
async function deliveredIds(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data } = await sb.from("shipments").select("order_id").in("order_id", ids).not("delivered_at", "is", null).is("cancelled_at", null);
  return new Set((data ?? []).map((r: any) => String(r.order_id)));
}

/* купувачът: поръчките му с този продукт, които са доставени (най-новата първа) */
async function buyer(req: Request, p: any, body: any) {
  const cols = "id, created_at, customer_name, phone, items, status, review_token";
  let rows: any[] = [];
  const t = cut(body.token, 64);
  if (t) {
    if (t.length < 20) bad("Линкът за отзив не е валиден.");
    const { data } = await sb.from("orders").select(cols).eq("review_token", t).limit(1);
    rows = data ?? [];
    if (!rows.length) bad("Линкът за отзив не е валиден или е остарял. Можете да оставите отзив и с телефона, с който поръчахте.");
  } else {
    const ph = normPhone(body.phone);
    if (ph.length < 9 || ph.length > 13) bad("Въведете телефона, с който поръчахте.");
    await throttle(req);
    const { data } = await sb.from("orders").select(cols).neq("status", "cancelled").order("created_at", { ascending: false }).limit(5000);
    rows = (data ?? []).filter((o: any) => normPhone(o.phone) === ph);
  }
  const withItem = rows.filter((o) => o.status !== "cancelled" && (Array.isArray(o.items) ? o.items : []).some((i: any) => itemIs(i, p)));
  const shipped = await deliveredIds(withItem.filter((o) => o.status !== "done").map((o) => String(o.id)));
  const ok = withItem.filter((o) => o.status === "done" || shipped.has(String(o.id)))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  if (!ok.length) {
    if (t && rows.length) bad("В тази поръчка няма „" + nameOf(p) + "“ или тя още не е доставена.");
    bad(withItem.length
      ? "Поръчката ви още не е отбелязана като доставена. Ще можете да оставите отзив веднага след като я получите."
      : "Не намираме доставена поръчка на „" + nameOf(p) + "“ с този телефон. Въведете телефона, с който поръчахте.");
  }
  return { orders: ok, source: t ? "link" : "phone" };
}

async function existing(p: any, orders: any[]) {
  const { data } = await sb.from("reviews").select("id, rating, body, author, photo_url, status, created_at, order_id")
    .eq("product_id", p.id).in("order_id", orders.map((o) => o.id)).order("created_at", { ascending: false }).limit(1);
  return data?.[0] ?? null;
}

/* адресите на страниците на продуктите (списъкът, който генераторът публикува със сайта) */
let pagesCache: { at: number; list: any[] } | null = null;
async function pages() {
  if (pagesCache && Date.now() - pagesCache.at < 3600000) return pagesCache.list;
  let list: any[] = [];
  try {
    const t = await (await fetch(SITE + "products-pages.js", { signal: AbortSignal.timeout(8000) })).text();
    const m = t.match(/UM_PRODUCT_PAGES\s*=\s*(\[[\s\S]*?\]);/);
    list = m ? JSON.parse(m[1]) : [];
  } catch (_e) { list = []; }
  pagesCache = { at: Date.now(), list };
  return list;
}
async function pageUrl(pid: string) {
  const f = (await pages()).find((x) => String(x.id) === pid)?.file;
  return SITE + (f || "produkt.html?id=" + encodeURIComponent(pid));
}
/* снимката на продукта за имейла — JPEG копието в сайта (img/p/), както и за споделяне */
const MIRROR = /\/storage\/v1\/object\/public\/[\w-]+\/([\w.-]+)\.(?:jpe?g|png|webp)$/i;
function imgOf(p: any) {
  const m = MIRROR.exec(p.image_url || "");
  if (m) return SITE + "img/p/" + m[1] + ".jpg";
  return /^https?:/i.test(p.image_url || "") ? p.image_url : SITE + "img/apples.jpg";
}
/* продуктите в поръчката, които още се продават, с линк за отзив към всеки */
async function orderLinks(o: any) {
  const { data: prods } = await sb.from("products").select("id, name, category, image_url").eq("active", true);
  const items: any[] = Array.isArray(o.items) ? o.items : [];
  const mine = (prods ?? []).filter((p: any) => items.some((i) => itemIs(i, p)));
  const out = [];
  for (const p of mine) {
    const u = await pageUrl(String(p.id));
    out.push({ product_id: p.id, name: nameOf(p), img: imgOf(p), url: u + (u.includes("?") ? "&" : "?") + "otziv=" + o.review_token + "#otzivi" });
  }
  return out;
}
async function ensureToken(o: any) {
  if (o.review_token) return o.review_token;
  const t = token();
  await sb.from("orders").update({ review_token: t }).eq("id", o.id).is("review_token", null);
  const { data } = await sb.from("orders").select("review_token").eq("id", o.id).single();
  o.review_token = data?.review_token || t;
  return o.review_token;
}

// ---------------------------------------------------------------- код за отстъпка за отзив
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // без 0/O, 1/I/L — лесни за преписване
function randPart(n: number) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => ALPHA[x % ALPHA.length]).join("");
}
/* кодът за отзив към поръчката — създава се при първия отзив и после само се връща */
async function reviewCode(orderId: string, reviewId?: string) {
  const cols = "id, code, percent, used_at, emailed_at, active";
  const find = async () => (await sb.from("discount_codes").select(cols).eq("source", "review").eq("order_id", orderId).maybeSingle()).data;
  const had = await find();
  if (had) return had.active === false ? null : had;   // вече даден (спрян от собственика → не се показва)
  const set = await voucherSetting();
  if (!set.enabled) return null;                       // ваучерите за отзив са изключени
  for (let i = 0; i < 5; i++) {
    const { data, error } = await sb.from("discount_codes").insert({
      code: "OTZIV-" + randPart(7), percent: set.percent, source: "review", order_id: orderId, review_id: reviewId ?? null,
      note: "За отзив",
    }).select(cols).single();
    if (data) return data;
    if (error && /order/.test(error.message || "")) { const x = await find(); if (x) return x; }   // създаден междувременно
  }
  return null;
}
async function sendVoucher(o: any, vc: any) {
  const first = String(o.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const shop = SITE + "?kod=" + encodeURIComponent(vc.code) + "#shop";
  const WHY = "Получавате това писмо, защото оставихте отзив за поръчка от umarevska-yabalka.com.";
  const body = kicker("Благодарим за отзива")
    + h1("Благодарим" + (first ? ", " + escH(first) : "") + "!")
    + para("Отзивът ви е получен — ще го публикуваме след кратка проверка. Както обещахме, ето вашия код за <strong>" + vc.percent + "% отстъпка</strong> за следващата поръчка:")
    + voucher(vc.code, vc.percent, shop)
    + h2("Как да използвате кода")
    + steps([
      "Натиснете „Пазарувайте с отстъпката“ — кодът се запазва и ще се приложи сам. Или отворете <a href=\"" + SITE + "\" style=\"color:" + K.green + ";font-weight:bold\">umarevska-yabalka.com</a> и добавете продукти в кошницата.",
      "Във формата за поръчка натиснете „Имате код за отстъпка?“, въведете кода и натиснете „Приложи“.",
      "Отстъпката се приспада веднага от цената на продуктите — виждате новата сума преди да поръчате.",
    ])
    + panel(`<strong style="color:${K.ink}">Условия:</strong> кодът важи за една поръчка, отстъпката е от цената на продуктите (без доставката) и не се комбинира с друг код.`)
    + small("Въпрос? Обадете се на 089 679 9117 — с удоволствие ще помогнем.");
  const html = layout({ title: "Вашият код за " + vc.percent + "% отстъпка", preheader: "Благодарим за отзива! Вашият код: " + vc.code + " — " + vc.percent + "% отстъпка за следващата поръчка.", body, why: WHY });
  const text = [
    "Благодарим" + (first ? ", " + first : "") + "!", "",
    "Отзивът ви е получен — ще го публикуваме след кратка проверка.",
    "Ето вашия код за " + vc.percent + "% отстъпка за следващата поръчка:", "",
    "    " + vc.code, "",
    "Как да го използвате:",
    "1. Отворете " + shop + " — кодът ще се приложи сам. Или добавете продукти в кошницата на " + SITE + ".",
    "2. Във формата за поръчка натиснете „Имате код за отстъпка?“, въведете кода и натиснете „Приложи“.",
    "3. Отстъпката се приспада от цената на продуктите.", "",
    "Кодът важи за една поръчка, отстъпката е от цената на продуктите (без доставката).",
  ].join("\n") + textFooter(WHY);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + API_KEY, "Content-Type": "application/json", "Idempotency-Key": "review-voucher-" + vc.id },
    body: JSON.stringify({ from: FROM, to: [o.email], subject: "Вашият код за " + vc.percent + "% отстъпка — благодарим за отзива", html, text, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
  });
  if (!res.ok) await res.body?.cancel();
  return res.ok;
}
/* след отзив: кодът (нов или вече даден) + имейл, ако поръчката има имейл и още не е пращан */
async function voucherFor(orderId: string, reviewId?: string) {
  const vc = await reviewCode(orderId, reviewId);
  if (!vc) return null;
  let emailed = !!vc.emailed_at;
  if (!emailed && !vc.used_at && API_KEY) {
    const { data: o } = await sb.from("orders").select("email, customer_name").eq("id", orderId).maybeSingle();
    if (o && okEmail(o.email)) {
      /* маркира преди пращане, за да не тръгнат две писма при двоен клик */
      const { data: mine } = await sb.from("discount_codes").update({ emailed_at: new Date().toISOString() }).eq("id", vc.id).is("emailed_at", null).select("id");
      if (mine?.length) {
        let ok = false;
        try { ok = await sendVoucher(o, vc); } catch (_e) { ok = false; }
        if (ok) emailed = true;
        else await sb.from("discount_codes").update({ emailed_at: null }).eq("id", vc.id);
      }
    }
  }
  return { code: vc.code, percent: vc.percent, used: !!vc.used_at, emailed };
}

// ---------------------------------------------------------------- действия
type Ctx = { req: Request; body: any };
const ACTIONS: Record<string, (x: Ctx) => Promise<unknown>> = {
  async check({ req, body }) {
    const p = await product(body.product_id);
    const { orders } = await buyer(req, p, body);
    const o = orders[0];
    const r = await existing(p, orders);
    const others = body.token ? (await orderLinks({ ...o, review_token: cut(body.token, 64) })).filter((x) => x.product_id !== p.id) : [];
    return {
      first: String(o.customer_name ?? "").trim().split(/\s+/)[0] || "",
      author: r?.author || shortName(o.customer_name),
      purchased_on: String(o.created_at).slice(0, 10),
      review: r ? { rating: r.rating, body: r.body, author: r.author, photo_url: r.photo_url, status: r.status, created_at: r.created_at } : null,
      others,
    };
  },

  async submit({ req, body }) {
    const p = await product(body.product_id);
    const { orders, source } = await buyer(req, p, body);
    const rating = Math.round(Number(body.rating));
    if (!(rating >= 1 && rating <= 5)) bad("Изберете оценка от 1 до 5 звезди.");
    const text = String(body.body ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 2000);
    const author = cut(body.author, 60) || shortName(orders[0].customer_name);
    if (author.length < 2) bad("Въведете име, което да се покаже.");
    const old = await existing(p, orders);
    const now = new Date().toISOString();
    const row: Record<string, unknown> = { rating, body: text, author, status: "pending", updated_at: now };
    let id = old?.id as string | undefined;
    if (old) {
      const { error } = await sb.from("reviews").update(row).eq("id", old.id);
      if (error) bad("Отзивът не се записа. Опитайте пак.");
    } else {
      const o = orders[0];
      const { data, error } = await sb.from("reviews").insert({
        ...row, product_id: p.id, order_id: o.id, purchased_on: String(o.created_at).slice(0, 10), source,
      }).select("id").single();
      if (error || !data) bad("Отзивът не се записа. Опитайте пак.");
      id = data!.id;
    }
    /* снимка: JPEG, вече смалена в браузъра */
    if (body.remove_photo && old?.photo_url) await sb.from("reviews").update({ photo_url: null }).eq("id", id);
    if (body.photo) {
      let bytes: Uint8Array;
      try { bytes = Uint8Array.from(atob(String(body.photo).replace(/^data:image\/\w+;base64,/, "")), (c) => c.charCodeAt(0)); }
      catch (_e) { bytes = new Uint8Array(); }
      if (bytes.length < 1000 || bytes.length > 2 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8) bad("Снимката не можа да се прочете. Опитайте с друга снимка (JPEG, до 2 MB).");
      const path = id + "/" + Date.now().toString(36) + ".jpg";
      const up = await sb.storage.from("reviews").upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      if (up.error) bad("Снимката не се качи. Опитайте пак или изпратете отзива без снимка.");
      const url = sb.storage.from("reviews").getPublicUrl(path).data.publicUrl;
      await sb.from("reviews").update({ photo_url: url }).eq("id", id);
    }
    if (old) {   /* редакция → известие като за нов отзив */
      await sb.from("reviews").update({ notified_at: null }).eq("id", id);
      fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/notify", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    }
    let vch = null;
    try { vch = await voucherFor(String(orders[0].id), id); } catch (e) { console.error(e); }
    return { saved: true, edited: !!old, voucher: vch };
  },

  async link({ req, body }) {
    if (!(await isAdmin(req))) bad("Нужен е вход на администратор.");
    const { data: o } = await sb.from("orders").select("id, code, items, review_token, customer_name, phone").eq("id", String(body.order_id ?? "")).maybeSingle();
    if (!o) bad("Поръчката не е намерена.");
    await ensureToken(o);
    return { links: await orderLinks(o), voucher: await voucherSetting() };
  },

  async invite() {
    /* веднъж на ден: следите от проверките по телефон се пазят до 7 дни (Политиката за поверителност) */
    await sb.from("review_attempts").delete().lt("at", new Date(Date.now() - 7 * 86400000).toISOString());
    if (!API_KEY) return { skipped: "no-key" };
    const now = Date.now();
    const { data: due } = await sb.from("orders").select("id")
      .eq("status", "done").is("review_invited_at", null).not("email", "is", null)
      .lte("done_at", new Date(now - INVITE_AFTER_DAYS * 86400000).toISOString())
      .gte("done_at", new Date(now - INVITE_UNTIL_DAYS * 86400000).toISOString())
      .order("done_at").limit(25);
    if (!due?.length) return { sent: 0 };
    const vset = await voucherSetting();
    /* маркира ги; връща само маркираните от това извикване */
    const { data: mine } = await sb.from("orders").update({ review_invited_at: new Date().toISOString() })
      .in("id", due.map((r: any) => r.id)).is("review_invited_at", null)
      .select("id, code, customer_name, email, items, review_token");
    let sent = 0, skipped = 0;
    for (const o of mine ?? []) {
      if (!okEmail(o.email)) { skipped++; continue; }
      await ensureToken(o);
      const links = await orderLinks(o);
      if (!links.length) { skipped++; continue; }
      const { data: done } = await sb.from("reviews").select("product_id").eq("order_id", o.id);
      const left = links.filter((l) => !(done ?? []).some((r: any) => r.product_id === l.product_id));
      if (!left.length) { skipped++; continue; }
      let ok = false;
      try { ok = await sendInvite(o, left, vset); } catch (_e) { ok = false; }
      if (ok) sent++;
      else await sb.from("orders").update({ review_invited_at: null }).eq("id", o.id);   // пак утре
    }
    return { sent, skipped };
  },
};

async function sendInvite(o: any, links: { name: string; url: string; img?: string }[], vset = { enabled: false, percent: 5 }) {
  const pc = vset.percent;
  const first = String(o.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const WHY = "Получавате това писмо еднократно, защото поръчахте от umarevska-yabalka.com. Не искате покани за отзив? Пишете ни на "
    + `<a href="mailto:${OPT_OUT}" style="color:#8a8077">${OPT_OUT}</a>.`;
  const card = (l: { name: string; url: string; img?: string }) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr>
      <td bgcolor="${K.soft}" style="background:${K.soft};border:1px solid ${K.line};border-radius:14px;padding:12px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="76" valign="middle"><a href="${escH(l.url)}"><img src="${escH(l.img || SITE + "img/apples.jpg")}" width="64" height="64" alt=""
            style="display:block;width:64px;height:64px;border-radius:10px;object-fit:cover;border:0"></a></td>
          <td valign="middle" style="font-family:${F.SANS}">
            <a href="${escH(l.url)}" style="font-family:${F.SERIF};font-size:17px;font-weight:bold;color:${K.deep};text-decoration:none">${escH(l.name)}</a><br>
            <a href="${escH(l.url)}" style="text-decoration:none">${stars()}</a></td>
          <td align="right" valign="middle" style="padding-left:8px">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${K.red}" style="background:${K.red};border-radius:999px">
              <a href="${escH(l.url)}" style="display:inline-block;padding:10px 16px;font-family:${F.SANS};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;white-space:nowrap">Оценете</a></td></tr></table></td>
        </tr></table></td></tr></table>`;
  const body = kicker("Вашето мнение")
    + h1("Как ви се стори поръчката" + (first ? ", " + escH(first) : "") + "?")
    + para(`Надяваме се поръчка <strong style="color:${K.ink}">${escH(o.code)}</strong> да ви е харесала. Ще се радваме на кратък отзив — помага на другите купувачи да изберат и на нас да ставаме по-добри. Отнема минута.`)
    + (vset.enabled ? panel(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td width="58" valign="middle"><div style="width:46px;height:46px;line-height:46px;border-radius:23px;background:${K.gold};text-align:center;font-family:${F.SERIF};font-size:17px;font-weight:bold;color:${K.ink}">${pc}%</div></td>
        <td valign="middle" style="font-family:${F.SANS};font-size:14px;line-height:1.5;color:${K.text}"><strong style="color:${K.ink};font-size:15px">${pc}% отстъпка за отзива ви</strong><br>
          След като оставите отзив, веднага получавате код за ${pc}% отстъпка за следващата поръчка — на екрана и по имейл. Важи за всеки отзив, независимо от оценката.</td></tr></table>`) : "")
    + links.map(card).join("")
    + (links.length === 1 ? "" : small("Можете да оцените всеки продукт поотделно."))
    + `<div style="height:6px;line-height:6px;font-size:0">&nbsp;</div>`
    + small(`<strong style="color:${K.green}">✓ Потвърдена покупка.</strong> Линкът е личен — с него отзивът ви се отбелязва като потвърдена покупка, без да въвеждате телефон. Публикуваме всички отзиви, добри и лоши, след кратка проверка.`);
  const html = layout({ title: "Как ви се стори поръчката?", preheader: "Оценете " + links.map((l) => l.name).join(", ") + (vset.enabled ? " и вземете код за " + pc + "% отстъпка" : "") + " — отнема минута.", body, why: WHY });
  const text = [
    "Как ви се стори поръчката" + (first ? ", " + first : "") + "?", "",
    "Надяваме се поръчка " + o.code + " да ви е харесала. Ще се радваме на кратък отзив:", "",
    ...(vset.enabled ? [pc + "% отстъпка за отзива: след като оставите отзив, веднага получавате код за " + pc + "% отстъпка за следващата поръчка (на екрана и по имейл). Важи за всеки отзив, независимо от оценката.", ""] : []),
    ...links.map((l) => l.name + ": " + l.url), "",
    "Линкът е личен — с него отзивът се отбелязва като „Потвърдена покупка“.",
  ].join("\n") + textFooter("Получавате това писмо еднократно. Не искате покани за отзив? Пишете ни на " + OPT_OUT + ".");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + API_KEY, "Content-Type": "application/json", "Idempotency-Key": "review-invite-" + o.id },
    body: JSON.stringify({ from: FROM, to: [o.email], subject: (vset.enabled ? "Как ви се стори поръчката? Оценете я и вземете " + pc + "% отстъпка" : "Как ви се стори поръчката?") + " (поръчка " + o.code + ")", html, text, ...(REPLY_TO ? { reply_to: REPLY_TO } : {}) }),
  });
  if (!res.ok) await res.body?.cancel();
  return res.ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Само POST." }, 405);
  let body: any = {};
  try { body = await req.json(); } catch (_e) { body = {}; }
  const fn = ACTIONS[String(body.action || "")];
  if (!fn) return json({ error: "Непознато действие." }, 400);
  try {
    return json({ ok: true, ...(await fn({ req, body }) as object) });
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    return json({ error: e instanceof Bad ? e.message : "Възникна грешка. Опитайте пак след малко." }, 400);
  }
});
