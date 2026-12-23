// Табът „Имейли“ в панела и благодарственото писмо с ваучер — Умаревска Ябълка.
//
// POST { action, ... }:
//   previews {}          (само собственикът)       → как изглежда всяко писмо, с примерни данни и същите шаблони, с които се праща
//   waiting  {}          (само собственикът)       → кой предстои да получи благодарственото писмо и кога
//   thanks   {}          (по график, веднъж на ден) → ваучер и писмо за клиентите с отзив от 5 звезди, които отдавна не са поръчвали
//   unsubscribe { id }   (от страницата otpisvane.html) → адресът повече не получава покани за отзив и отстъпки
// POST ?unsub=<id> прави същото — това е отписването с един клик, което Gmail и Outlook показват до подателя.
//
// thanks не вярва на заявката: базата решава кой отговаря на условията (um_thanks_candidates), всеки клиент
// получава един ваучер, а спряното от панела писмо не тръгва. Затова е безопасно адресът да е публичен.
import { createClient } from "npm:@supabase/supabase-js@2";
import { deliver, mailSettings, okEmail } from "../_shared/outbox.ts";
import { renderOrder } from "../_shared/t-order.ts";
import { imgOf, nameOf, renderInvite, renderVoucher } from "../_shared/t-reviews.ts";
import { renderThanks } from "../_shared/t-thanks.ts";
import { renderWithdrawal } from "../_shared/t-withdrawal.ts";

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const SITE = "https://umarevska-yabalka.com/";
const PER_RUN = 25;            // най-много благодарствени писма на ден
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

async function candidates(days: number) {
  const { data, error } = await sb.rpc("um_thanks_candidates", { p_days: days });
  if (error) throw new Error("um_thanks_candidates: " + error.message);
  return (data ?? []) as { order_id: string; order_code: string; customer_name: string; email: string; last_order_at: string; due_at: string; code_id: string | null }[];
}

// ---------------------------------------------------------------- ваучерът
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // без 0/O, 1/I/L — лесни за преписване
const randPart = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => ALPHA[x % ALPHA.length]).join("");

/* нов код или останалият от неуспешен опит; маркира го като пратен, за да не тръгне две писма при две извиквания наведнъж */
async function claimCode(c: { order_id: string; code_id: string | null }, percent: number) {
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
  async previews({ req }) {
    await needAdmin(req);
    const [set, { data: rv }, { data: prods }] = await Promise.all([
      mailSettings(sb),
      sb.from("site_settings").select("value").eq("key", "review_voucher").maybeSingle(),
      sb.from("products").select("id, name, category, image_url, price").eq("active", true).order("sort").limit(2),
    ]);
    const review = { enabled: rv?.value?.enabled !== false, percent: whole(rv?.value?.percent, 1, 90, 5), mailed: set.voucher.enabled };
    const now = new Date().toISOString();
    const list: any[] = prods ?? [];
    const items = list.map((p, i) => ({ name: nameOf(p), meta: p.category === "variety" ? "5 кг" : "1 бр.", qty: i + 1, price: (Number(p.price) || 2) * (p.category === "variety" ? 5 : 1) }));
    const total = items.reduce((a, i) => a + i.qty * i.price, 0);
    const who = { customer_name: "Мария Георгиева", email: "maria@example.com" };
    const order = { ...who, code: "UY-PRIMER", created_at: now, items, total, subtotal: total, delivery: "office", courier: "econt", city: "гр. Ловеч", office_name: "Офис „Център“" };
    const out = {
      order: renderOrder(order),
      withdrawal: renderWithdrawal({ ...who, created_at: now, message: "Отказвам се от договора за покупка на:\n1 × Натурален ябълков сок\n\nПоръчка: UY-PRIMER\nИме: Мария Георгиева" }),
      invite: renderInvite(order, list.map((p) => ({ name: nameOf(p), img: imgOf(p), url: SITE })), review),
      voucher: renderVoucher(who, { code: "OTZIV-PRIMER7", percent: review.percent }),
      thanks: renderThanks(who, { code: "DAR-PRIMER7", percent: thanksOptions(set.thanks.options).percent }, SITE + "otpisvane.html"),
    };
    return { previews: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { subject: v.subject, html: v.html }])) };
  },

  async waiting({ req }) {
    await needAdmin(req);
    const { days } = thanksOptions((await mailSettings(sb)).thanks.options);
    return { days, list: await candidates(days) };
  },

  async thanks() {
    await sb.from("email_log").delete().lt("created_at", new Date(Date.now() - KEEP_DAYS * 86400000).toISOString());
    if (!Deno.env.get("RESEND_API_KEY")) return { skipped: "no-key" };
    const set = (await mailSettings(sb)).thanks;
    if (!set.enabled) return { skipped: "off" };
    const { percent, days } = thanksOptions(set.options);
    const now = Date.now();
    const due = (await candidates(days)).filter((c) => Date.parse(c.due_at) <= now && okEmail(c.email)).slice(0, PER_RUN);
    let sent = 0, failed = 0;
    for (const c of due) {
      const vc = await claimCode(c, percent);
      if (!vc) continue;
      const id = crypto.randomUUID();
      let ok = false;
      try {
        ok = await deliver(sb, {
          kind: "thanks", id, to: c.email, name: c.customer_name, order_id: c.order_id, code_id: vc.id, key: "thanks-" + vc.id,
          headers: {
            "List-Unsubscribe": `<${URL_BASE}/functions/v1/emails?unsub=${id}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          ...renderThanks(c, vc, SITE + "otpisvane.html?id=" + id),
        });
      } catch (e) { console.error(e); }
      if (ok) sent++;
      else { failed++; await sb.from("discount_codes").update({ emailed_at: null }).eq("id", vc.id); }   // пак утре, със същия код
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
