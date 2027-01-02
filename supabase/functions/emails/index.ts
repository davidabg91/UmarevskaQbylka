// Табът „Имейли“ в панела, благодарственото писмо с ваучер, подсещането и празничното писмо — Умаревска Ябълка.
//
// POST { action, ... }:
//   previews { kind?, draft? } (само собственикът)       → как изглежда всяко писмо, с примерни данни и същите шаблони, с които се праща;
//                                                    draft = още незапазена редакция на подсещането или празничното писмо (kind)
//   waiting  {}          (само собственикът)       → кой предстои да получи благодарственото писмо, подсещането и празничното писмо и кога
//   shipped  {}          (по график, на 10 минути през деня) → товарителницата до клиента, щом куриерът приеме пратката
//   stock    {}          (по график, на 5 минути, само ако има чакащи) → изчерпан продукт е отново наличен: писмо до записалите се
//   thanks   {}          (по график, веднъж на ден) → ваучер и писмо за клиентите с отзив от 5 звезди, които отдавна не са поръчвали
//   reminder {}          (по график, веднъж на ден) → подсещане за клиентите, които отдавна не са поръчвали, със или без отзив
//   holiday  {}          (по график, на 15 минути през деня) → празничният поздрав от избраната в панела дата, на части
//   unsubscribe { id }   (от страницата otpisvane.html) → адресът повече не получава покани за отзив и отстъпки
// POST ?unsub=<id> прави същото — това е отписването с един клик, което Gmail и Outlook показват до подателя.
//
// Писмата по график не вярват на заявката: базата решава кой отговаря на условията (um_*_candidates) и не допуска второ писмо, а спряното от панела не тръгва. Затова е безопасно адресът да е публичен.
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliver, mailSettings, okEmail } from "../_shared/outbox.ts";
import { renderOrder } from "../_shared/t-order.ts";
import { imgOf, nameOf, renderInvite, renderVoucher } from "../_shared/t-reviews.ts";
import { HOLIDAYS, holidayCampaign, holidayDefaults, holidayOptions, renderHoliday } from "../_shared/t-holiday.ts";
import { REMINDER, reminderOptions, renderReminder } from "../_shared/t-reminder.ts";
import { renderShipped } from "../_shared/t-shipped.ts";
import { renderStock } from "../_shared/t-stock.ts";
import { renderThanks } from "../_shared/t-thanks.ts";
import { renderWithdrawal } from "../_shared/t-withdrawal.ts";

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const SITE = "https://umarevska-yabalka.com/";
const PER_RUN = 25;            // най-много писма от вид наведнъж
/* Resend приема 100 писма на ден за всички сайтове в акаунта. Рекламните спират на 75, за да има място за потвържденията на поръчките. */
const DAY_ROOM = 75;
const STOCK_ROOM = 90;         // писмото „отново в наличност“ е поискано от клиента → може да ползва повече от дневния лимит
const HOLIDAY_DAYS = 3;        // празничното писмо тръгва на избраната дата и продължава най-много още 2 дни
const NOT_IN_SHOP = ["1771b64c-ecb6-4f8e-80bd-c0f5f8c4a76d"];   // коледната кутия не е в магазина (както в um-products.js)
const KEEP_DAYS = 730;         // дневникът пази писмата 2 години (Политиката за поверителност)
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const isId = (s: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s ?? ""));

class Bad extends Error {}
const bad = (m: string): never => { throw new Bad(m); };

async function needAdmin(req: Request) {
  const t = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (t && !t.startsWith("sb_")) {
    const { data: u } = await sb.auth.getUser(t);
    const email = u?.user?.email ?? "";
    if (email) {
      const { data } = await sb.from("admins").select("email").ilike("email", email).maybeSingle();
      if (data) return;
    }
  }
  bad("Нужен е вход на администратор.");
}

const whole = (v: unknown, min: number, max: number, def: number) => {
  const n = Math.round(Number(v));
  return n >= min && n <= max ? n : def;
};
const thanksOptions = (o: Record<string, any>) => ({ percent: whole(o?.percent, 1, 90, 5), days: whole(o?.days, 7, 365, 30) });

type Candidate = { order_id: string; order_code: string; customer_name: string; email: string; last_order_at: string; due_at: string; code_id?: string | null };
async function candidates(fn: "um_thanks_candidates" | "um_reminder_candidates" | "um_holiday_candidates", arg: { p_days: number } | { p_campaign: string }) {
  const { data, error } = await sb.rpc(fn, arg);
  if (error) throw new Error(fn + ": " + error.message);
  return (data ?? []) as Candidate[];
}
const dueNow = (list: Candidate[], room: number) => list.filter((c) => (!c.due_at || Date.parse(c.due_at) <= Date.now()) && okEmail(c.email)).slice(0, Math.min(PER_RUN, room));
/* колко рекламни писма още може да тръгнат днес (денят на Resend е по UTC) */
async function roomToday(max = DAY_ROOM) {
  const { count, error } = await sb.from("email_log").select("id", { count: "exact", head: true }).gte("created_at", new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  if (error) throw new Error("email_log: " + error.message);
  return Math.max(0, max - (count ?? 0));
}
/* датата и часът в България */
const sofia = (d = new Date()) => {
  const x = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(d).map((v) => [v.type, v.value]));
  return { day: `${x.year}-${x.month}-${x.day}`, hour: Number(x.hour) };
};
const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
/* краят на деня в България: 23:59:59 при +2 или +3 часа */
const endOfDay = (day: string) => ["+03:00", "+02:00"].map((z) => new Date(day + "T23:59:59" + z)).find((d) => { const s = sofia(d); return s.day === day && s.hour === 23; })!.toISOString();
/* линкът за отписване: в писмото води до страницата с бутона, а заглавията дават бутона „Отписване“ в Gmail и Outlook */
const unsubLink = (id: string) => SITE + "otpisvane.html?id=" + id;
const unsubHeaders = (id: string) => ({
  "List-Unsubscribe": `<${URL_BASE}/functions/v1/emails?unsub=${id}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});
/* адресът на страницата на продукт: готовата от списъка на сайта, а ако още няма такава — резервната */
async function productPages() {
  const js = await fetch(SITE + "products-pages.js", { signal: AbortSignal.timeout(8000) }).then((r) => r.text()).catch(() => "");
  let pages: any[] = [];
  try { pages = JSON.parse(js.match(/UM_PRODUCT_PAGES\s*=\s*(\[[\s\S]*?\]);/)?.[1] ?? "[]"); } catch (_e) { pages = []; }
  return (id: string) => SITE + (pages.find((y) => String(y.id) === String(id))?.file || "produkt.html?id=" + encodeURIComponent(id));
}
/* първите три продукта от магазина, които могат да се поръчат */
async function shopProducts() {
  const [{ data }, pageOf] = await Promise.all([
    sb.from("products").select("id, name, category, image_url").eq("active", true).eq("sold_out", false).order("sort").limit(12),
    productPages(),
  ]);
  return (data ?? []).filter((x: any) => !NOT_IN_SHOP.includes(x.id)).slice(0, 3).map((x: any) => ({
    name: nameOf(x), img: imgOf(x), url: pageOf(x.id),
  }));
}

// ---------------------------------------------------------------- ваучерът
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // без 0/O, 1/I/L — лесни за преписване
const randPart = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => ALPHA[x % ALPHA.length]).join("");

/* нов код или останалият от неуспешен опит; маркира го като пратен, за да не тръгне две писма при две извиквания наведнъж */
async function claimCode(c: Candidate, percent: number) {
  const cols = "id, code, percent";
  if (c.code_id) {
    const { data } = await sb.from("discount_codes").update({ emailed_at: new Date().toISOString() })
      .eq("id", c.code_id).is("emailed_at", null).is("used_at", null).eq("active", true).select(cols);
    return data?.[0] ?? null;
  }
  for (let i = 0; i < 3; i++) {
    const { data, error } = await sb.from("discount_codes").insert({
      code: "DAR-" + randPart(7), percent, source: "thanks", order_id: c.order_id,
      note: "Благодарност за 5 звезди", emailed_at: new Date().toISOString(),
    }).select(cols).single();
    if (data) return data;
    if (!/discount_codes_code_key/.test(error?.message ?? "")) return null;   // друго извикване вече го е създало
  }
  return null;
}

/* кодът към подсещането или празничното писмо: един за последната поръчка на клиента (и за празника); при нов опит се ползва същият */
async function mailCode(row: { source: "reminder" | "holiday"; order_id: string; percent: number; note: string; campaign?: string; expires_at?: string }, prefix: string) {
  const cols = "id, code, percent, used_at, active, emailed_at";
  const find = async () => {
    const q = sb.from("discount_codes").select(cols).eq("source", row.source).eq("order_id", row.order_id);
    return (await (row.campaign ? q.eq("campaign", row.campaign) : q).maybeSingle()).data;
  };
  let c = await find();
  /* останал от неуспешен опит → с отстъпката и срока, които са избрани сега */
  if (c && !c.emailed_at) c = (await sb.from("discount_codes").update({ percent: row.percent, expires_at: row.expires_at ?? null }).eq("id", c.id).select(cols).single()).data ?? c;
  for (let i = 0; !c && i < 3; i++) {
    const { data } = await sb.from("discount_codes").insert({ code: prefix + randPart(7), ...row }).select(cols).single();
    c = data ?? await find();
  }
  return c && c.active && !c.used_at ? c : null;
}

async function unsubscribe(id: unknown) {
  if (!isId(id)) return false;
  const { data } = await sb.from("email_log").select("email").eq("id", String(id)).maybeSingle();
  if (!data) return false;
  const { error } = await sb.from("email_optouts")
    .upsert({ email: String(data.email).trim().toLowerCase(), source: "link" }, { onConflict: "email", ignoreDuplicates: true });
  return !error;
}

// ---------------------------------------------------------------- действия
type Ctx = { req: Request; body: any };
const ACTIONS: Record<string, (x: Ctx) => Promise<object>> = {
  async previews({ req, body }) {
    await needAdmin(req);
    const [set, shop, { data: rv }, { data: prods }] = await Promise.all([
      mailSettings(sb),
      shopProducts(),
      sb.from("site_settings").select("value").eq("key", "review_voucher").maybeSingle(),
      sb.from("products").select("id, name, category, image_url, price").eq("active", true).order("sort").limit(2),
    ]);
    const review = { enabled: rv?.value?.enabled !== false, percent: whole(rv?.value?.percent, 1, 90, 5), mailed: set.voucher.enabled };
    const draft = (k: "reminder" | "holiday") => (body.draft && (body.kind ?? "reminder") === k ? body.draft : set[k].options);
    const rem = reminderOptions(draft("reminder")), hol = holidayOptions(draft("holiday"));
    const now = new Date().toISOString();
    const list: any[] = prods ?? [];
    const items = list.map((p, i) => ({ name: nameOf(p), meta: p.category === "variety" ? "5 кг" : "1 бр.", qty: i + 1, price: (Number(p.price) || 2) * (p.category === "variety" ? 5 : 1) }));
    const total = items.reduce((a, i) => a + i.qty * i.price, 0);
    const who = { customer_name: "Мария Георгиева", email: "maria@example.com" };
    const order = { ...who, code: "UY-PRIMER", created_at: now, items, total, subtotal: total, delivery: "office", courier: "econt", city: "гр. Ловеч", office_name: "Офис „Център“" };
    const out = {
      order: renderOrder(order),
      shipped: renderShipped({
        ...who, order_code: order.code, items, courier: "econt", number: "1051234567890", receiver: "Офис: Ловеч, Офис „Център“", packs: 1,
        cod_amount: total, price: 4.2, currency: "EUR", expected_at: new Date(Date.now() + 86400000).toISOString(), events: [],
      }),
      stock: renderStock(list[0] ?? { name: "Натурален ябълков сок" }, imgOf(list[0] ?? {}), SITE + "#shop"),
      withdrawal: renderWithdrawal({ ...who, created_at: now, message: "Отказвам се от договора за покупка на:\n1 × Натурален ябълков сок\n\nПоръчка: UY-PRIMER\nИме: Мария Георгиева" }),
      invite: renderInvite(order, list.map((p) => ({ name: nameOf(p), img: imgOf(p), url: SITE })), review),
      voucher: renderVoucher(who, { code: "OTZIV-PRIMER7", percent: review.percent }),
      thanks: renderThanks(who, { code: "DAR-PRIMER7", percent: thanksOptions(set.thanks.options).percent }, SITE + "otpisvane.html"),
      reminder: renderReminder(who, rem, rem.percent ? { code: "YABALKA-PRIMER7", percent: rem.percent } : null, rem.products ? shop : [], SITE + "otpisvane.html"),
      holiday: renderHoliday(who, hol, hol.percent ? { code: HOLIDAYS[hol.holiday].prefix + "PRIMER7", percent: hol.percent } : null, hol.products ? shop : [], SITE + "otpisvane.html"),
    };
    return { defaults: { reminder: REMINDER, holiday: holidayDefaults }, previews: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { subject: v.subject, html: v.html }])) };
  },

  async waiting({ req }) {
    await needAdmin(req);
    const set = await mailSettings(sb);
    const campaign = holidayCampaign(holidayOptions(set.holiday.options));
    const [list, reminder, holiday, room] = await Promise.all([
      candidates("um_thanks_candidates", { p_days: thanksOptions(set.thanks.options).days }),
      candidates("um_reminder_candidates", { p_days: reminderOptions(set.reminder.options).days }),
      candidates("um_holiday_candidates", { p_campaign: campaign }),
      roomToday(),
    ]);
    return { list, reminder, holiday, campaign, room, day_room: DAY_ROOM };
  },

  /* базата решава кои пратки са приети от куриера и още нямат писмо (um_shipped_candidates) */
  async shipped() {
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    if (!(await mailSettings(sb)).shipped.enabled) return { skipped: "off" };
    const { data, error } = await sb.rpc("um_shipped_candidates");
    if (error) throw new Error("um_shipped_candidates: " + error.message);
    let sent = 0, failed = 0;
    for (const s of (data ?? []).filter((x: any) => okEmail(x.email)).slice(0, PER_RUN)) {
      let ok = false;
      const id = crypto.randomUUID();
      try {
        /* id → без запис в дневника писмото не тръгва; записът е уникален за пратката и второ извикване не праща пак */
        ok = await deliver(sb, { kind: "shipped", id, to: s.email, name: s.customer_name, order_id: s.order_id, shipment_id: s.shipment_id, key: "shipped-" + id, ...renderShipped(s) });
      } catch (e) { console.error(e); }
      if (ok) sent++; else failed++;
    }
    return { sent, failed };
  },

  /* изчерпан продукт е отново наличен: базата решава кой чака и откога е наличен (um_stock_candidates) */
  async stock() {
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    if (!(await mailSettings(sb)).stock.enabled) return { skipped: "off" };
    const { data, error } = await sb.rpc("um_stock_candidates");
    if (error) throw new Error("um_stock_candidates: " + error.message);
    const due = (data ?? []).filter((x: any) => okEmail(x.email)).slice(0, Math.min(PER_RUN, await roomToday(STOCK_ROOM)));
    if (!due.length) return { sent: 0, failed: 0 };
    const pageOf = await productPages();
    let sent = 0, failed = 0;
    for (const a of due) {
      let ok = false;
      const id = crypto.randomUUID();
      try {
        /* записът в дневника е уникален за записването → при две извиквания наведнъж второто не праща */
        ok = await deliver(sb, { kind: "stock", id, to: a.email, alert_id: a.alert_id, key: "stock-" + id, ...renderStock(a, imgOf(a), pageOf(a.product_id)) });
        if (ok) await sb.from("stock_alerts").update({ notified_at: new Date().toISOString() }).eq("id", a.alert_id);
      } catch (e) { console.error(e); }
      if (ok) sent++; else if (++failed >= 2 && !sent) break;      // стигнат лимит → не хабим опитите на останалите
    }
    return { sent, failed };
  },

  async thanks() {
    await sb.from("email_log").delete().lt("created_at", new Date(Date.now() - KEEP_DAYS * 86400000).toISOString());
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    const set = (await mailSettings(sb)).thanks;
    if (!set.enabled) return { skipped: "off" };
    const { percent, days } = thanksOptions(set.options);
    const due = dueNow(await candidates("um_thanks_candidates", { p_days: days }), await roomToday());
    let sent = 0, failed = 0;
    for (const c of due) {
      const vc = await claimCode(c, percent);
      if (!vc) continue;
      const id = crypto.randomUUID();
      let ok = false;
      try {
        ok = await deliver(sb, {
          kind: "thanks", id, to: c.email, name: c.customer_name, order_id: c.order_id, code_id: vc.id, key: "thanks-" + vc.id,
          headers: unsubHeaders(id), ...renderThanks(c, vc, unsubLink(id)),
        });
      } catch (e) { console.error(e); }
      if (ok) sent++;
      else { failed++; await sb.from("discount_codes").update({ emailed_at: null }).eq("id", vc.id); }   // пак утре, със същия код
    }
    return { sent, failed };
  },

  async reminder() {
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    const set = (await mailSettings(sb)).reminder;
    if (!set.enabled) return { skipped: "off" };
    const o = reminderOptions(set.options);
    const due = dueNow(await candidates("um_reminder_candidates", { p_days: o.days }), await roomToday());
    if (!due.length) return { sent: 0, failed: 0 };
    const products = o.products ? await shopProducts() : [];
    let sent = 0, failed = 0;
    for (const c of due) {
      const id = crypto.randomUUID();
      let ok = false;
      try {
        const vc = o.percent ? await mailCode({ source: "reminder", order_id: c.order_id, percent: o.percent, note: "От писмото за подсещане" }, "YABALKA-") : null;
        if (o.percent && !vc) { failed++; continue; }      // без код писмото не бива да тръгне: текстът може да го споменава
        /* записът в дневника е уникален за поръчката → при две извиквания наведнъж второто не праща */
        ok = await deliver(sb, {
          kind: "reminder", id, to: c.email, name: c.customer_name, order_id: c.order_id, code_id: vc?.id, key: "reminder-" + c.order_id,
          headers: unsubHeaders(id), ...renderReminder(c, o, vc, products, unsubLink(id)),
        });
        if (ok && vc) await sb.from("discount_codes").update({ emailed_at: new Date().toISOString() }).eq("id", vc.id);
      } catch (e) { console.error(e); }
      if (ok) sent++; else failed++;
    }
    return { sent, failed };
  },

  async holiday() {
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    const set = (await mailSettings(sb)).holiday;
    if (!set.enabled) return { skipped: "off" };
    const o = holidayOptions(set.options), campaign = holidayCampaign(o), now = sofia();
    if (!o.date || now.day < o.date || now.day >= addDays(o.date, HOLIDAY_DAYS)) return { skipped: "date" };
    if (now.hour < 9 || now.hour >= 20) return { skipped: "hour" };
    if (o.percent && o.until && o.until < now.day) return { skipped: "until" };
    /* току-що отказано писмо (например стигнат лимит) → нов опит чак след час */
    const { data: bad1 } = await sb.from("email_log").select("id").eq("kind", "holiday").eq("status", "failed").gte("created_at", new Date(Date.now() - 3600000).toISOString()).limit(1);
    if (bad1?.length) return { skipped: "failed" };
    const due = dueNow(await candidates("um_holiday_candidates", { p_campaign: campaign }), await roomToday());
    const products = due.length && o.products ? await shopProducts() : [];
    const h = HOLIDAYS[o.holiday];
    let sent = 0, failed = 0;
    for (const c of due) {
      const id = crypto.randomUUID();
      let ok = false;
      try {
        const vc = o.percent ? await mailCode({
          source: "holiday", order_id: c.order_id, percent: o.percent, campaign, note: "Подарък за празника: " + (o.holiday === "other" ? o.date.split("-").reverse().join(".") : h.name + " " + campaign.split("-")[1]),
          ...(o.until ? { expires_at: endOfDay(o.until) } : {}),
        }, h.prefix) : null;
        if (o.percent && !vc) { failed++; continue; }
        /* уникален запис за адрес и празник → при две извиквания наведнъж второто не праща */
        ok = await deliver(sb, {
          kind: "holiday", id, to: c.email, name: c.customer_name, order_id: c.order_id, code_id: vc?.id, campaign, key: "holiday-" + id,
          headers: unsubHeaders(id), ...renderHoliday(c, o, vc, products, unsubLink(id)),
        });
        if (ok && vc) await sb.from("discount_codes").update({ emailed_at: new Date().toISOString() }).eq("id", vc.id);
      } catch (e) { console.error(e); }
      if (ok) sent++; else if (++failed >= 2 && !sent) break;
    }
    return { sent, failed };
  },

  async unsubscribe({ body }) {
    if (!(await unsubscribe(body.id))) bad("Линкът не е валиден или е остарял.");
    return {};
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const unsub = new URL(req.url).searchParams.get("unsub");
  /* отворен в браузър, линкът само води до страницата с бутона — програмите, които проверяват линкове, не отписват никого */
  if (unsub && req.method === "GET") return new Response(null, { status: 302, headers: { Location: SITE + "otpisvane.html?id=" + encodeURIComponent(unsub) } });
  if (req.method !== "POST") return json({ error: "Само POST." }, 405);
  try {
    if (unsub) return json({ ok: await unsubscribe(unsub) });
    let body: any = {};
    try { body = await req.json(); } catch (_e) { body = {}; }
    const fn = ACTIONS[String(body.action || "")];
    if (!fn) return json({ error: "Непознато действие." }, 400);
    return json({ ok: true, ...(await fn({ req, body })) });
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    return json({ error: e instanceof Bad ? e.message : "Възникна грешка. Опитайте пак след малко." }, 400);
  }
});
