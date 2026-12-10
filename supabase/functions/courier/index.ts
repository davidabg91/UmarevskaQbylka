// Товарителници от админ панела — Умаревска Ябълка.
//
// Всички действия, освен „track“ и „price“ без вход, изискват вход на администратор (имейлът е в таблица admins).
// Акаунтите за куриерите се пазят САМО тук, на сървъра:
//   • в тайните на функцията (Supabase → Edge Functions → Secrets): ECONT_USER, ECONT_PASS, SPEEDY_USER, SPEEDY_PASS,
//     PIGEON_USER (API ключ), PIGEON_PASS (API секрет) — те са с предимство;
//   • или в таблица app_private, ако собственикът ги е въвел в панела (паролата никога не се връща към браузъра).
// Тестовият режим на Еконт ползва публичния тестов акаунт от документацията им (товарителниците не са истински).
//
// POST { action, ... }:
//   settings | save_settings | save_account | test | quote | create | manual | cancel | pdf | track | price
import { createClient } from "npm:@supabase/supabase-js@2";
import * as C from "./couriers.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ECONT_DEMO: C.Creds = { user: "iasp-dev", pass: "1Asp-dev" };   // публичен, от ee.econt.com/services
const COURIERS = ["econt", "speedy", "pigeon"] as const;
const isCourier = (c: string) => (COURIERS as readonly string[]).includes(c);
const NAMES: Record<string, string> = { econt: "Еконт", speedy: "Спиди", pigeon: "Pigeon Express" };
const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const num = (v: unknown, d = 0) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return isFinite(n) ? n : d; };

class Bad extends Error {}
const bad = (m: string): never => { throw new Bad(m); };

// ---------------------------------------------------------------- вход
async function isAdmin(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || token.startsWith("sb_")) return false;
  const { data: u } = await sb.auth.getUser(token);
  const email = u?.user?.email ?? "";
  if (!email) return false;
  const { data } = await sb.from("admins").select("email").ilike("email", email).maybeSingle();
  return !!data;
}

// ---------------------------------------------------------------- настройки
type Settings = {
  sender: { name: string; contact: string; phone: string; email: string };
  econt: {
    demo: boolean; from: "office" | "address"; office: string; officeName: string; city: string; postCode: string; address: string;
    payout: string; payoutName: string;      // споразумение за изплащане на наложения платеж ("" = по подразбиране в Еконт)
    sms: boolean; fragile: boolean;          // SMS известяване на получателя; „ЧУПЛИВО!“ в съдържанието
  };
  speedy: { from: "office" | "address"; office: string; officeName: string; service: number };
  pigeon: { from: "office" | "address"; office: string; officeName: string; city: string; length: number; width: number; height: number };
  contents: string;
  paper: "A6" | "A4";
  payAfterAccept: boolean;
  autoStatus: boolean;
};
const DEFAULTS: Settings = {
  sender: { name: "", contact: "", phone: "", email: "" },
  econt: { demo: true, from: "office", office: "", officeName: "", city: "", postCode: "", address: "", payout: "", payoutName: "", sms: true, fragile: true },
  speedy: { from: "office", office: "", officeName: "", service: 505 },
  pigeon: { from: "office", office: "", officeName: "", city: "", length: 40, width: 30, height: 25 },
  contents: "Ябълки",
  paper: "A6",
  payAfterAccept: false,
  autoStatus: true,
};
async function priv(key: string): Promise<string | null> {
  const { data } = await sb.from("app_private").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
const setPriv = (key: string, value: string) => sb.from("app_private").upsert({ key, value }, { onConflict: "key" });
async function getSettings(): Promise<Settings> {
  let s: any = {};
  try { s = JSON.parse((await priv("courier_settings")) || "{}"); } catch (_e) { s = {}; }
  return {
    ...DEFAULTS, ...s,
    sender: { ...DEFAULTS.sender, ...(s.sender || {}) },
    econt: { ...DEFAULTS.econt, ...(s.econt || {}) },
    speedy: { ...DEFAULTS.speedy, ...(s.speedy || {}) },
    pigeon: { ...DEFAULTS.pigeon, ...(s.pigeon || {}) },
  };
}
/* размер на пакет в см: цяло число от 1 до 300 */
const cm = (v: unknown, d: number) => { const n = Math.round(num(v, d)); return n >= 1 && n <= 300 ? n : d; };
function cleanSettings(x: any): Settings {
  const from = (v: unknown) => (v === "address" ? "address" : "office") as "office" | "address";
  return {
    sender: { name: cut(x?.sender?.name, 120), contact: cut(x?.sender?.contact, 60), phone: cut(x?.sender?.phone, 30), email: cut(x?.sender?.email, 160) },
    econt: {
      demo: !!x?.econt?.demo, from: from(x?.econt?.from), office: cut(x?.econt?.office, 20), officeName: cut(x?.econt?.officeName, 200),
      city: cut(x?.econt?.city, 120), postCode: cut(x?.econt?.postCode, 10), address: cut(x?.econt?.address, 300),
      payout: cut(x?.econt?.payout, 40), payoutName: cut(x?.econt?.payout, 40) ? cut(x?.econt?.payoutName, 200) : "",
      sms: x?.econt?.sms !== false, fragile: x?.econt?.fragile !== false,
    },
    speedy: {
      from: from(x?.speedy?.from), office: cut(x?.speedy?.office, 20), officeName: cut(x?.speedy?.officeName, 200),
      service: Math.round(num(x?.speedy?.service, 505)) || 505,
    },
    pigeon: {
      from: from(x?.pigeon?.from), office: cut(x?.pigeon?.office, 20), officeName: cut(x?.pigeon?.officeName, 200), city: cut(x?.pigeon?.city, 120),
      length: cm(x?.pigeon?.length, 40), width: cm(x?.pigeon?.width, 30), height: cm(x?.pigeon?.height, 25),
    },
    contents: cut(x?.contents, 100) || "Ябълки",
    paper: x?.paper === "A4" ? "A4" : "A6",
    payAfterAccept: !!x?.payAfterAccept,
    autoStatus: x?.autoStatus !== false,
  };
}

// ---------------------------------------------------------------- акаунти
async function storedAccount(courier: string): Promise<{ creds: C.Creds | null; source: "env" | "panel" | null }> {
  const U = Deno.env.get(courier.toUpperCase() + "_USER"), P = Deno.env.get(courier.toUpperCase() + "_PASS");
  if (U && P) return { creds: { user: U, pass: P }, source: "env" };
  try {
    const v = JSON.parse((await priv("courier_account_" + courier)) || "null");
    if (v?.user && v?.pass) return { creds: { user: String(v.user), pass: String(v.pass) }, source: "panel" };
  } catch (_e) { /* */ }
  return { creds: null, source: null };
}
/* връзката, с която се работи сега (Еконт в тестов режим → тестовият акаунт) */
async function conn(courier: string, env?: "live" | "demo"): Promise<C.Conn> {
  if (!isCourier(courier)) bad("За " + (NAMES[courier] || courier) + " няма връзка — въведете номера ръчно.");
  const s = await getSettings();
  const demo = courier === "econt" && (env ? env === "demo" : s.econt.demo);
  if (demo) return { courier: "econt", demo: true, creds: ECONT_DEMO };
  const a = await storedAccount(courier);
  if (!a.creds) bad("Няма въведен акаунт за " + NAMES[courier] + ". Отворете „Пратки“ → „Настройки на куриерите“.");
  return { courier: courier as C.Courier, demo: false, creds: a.creds! };
}
const masked = (u: string) => (u.length <= 3 ? u[0] + "…" : u.length > 14 ? u.slice(0, 8) + "…" + u.slice(-3) : u.slice(0, 2) + "…" + u.slice(-1));

// ---------------------------------------------------------------- изплащане на наложения платеж (Еконт)
/* Споразуменията се четат от профила в Еконт и се пазят тук (без цялата банкова сметка), за да излизат веднага в панела. */
type Payouts = { v: number; at: number; list: C.Payout[] };
const PAYOUTS_V = 3;       // 2: с името на клиента по споразумението · 3: с номера на департамента
async function keepPayouts(list: C.Payout[]): Promise<Payouts> {
  const v = { v: PAYOUTS_V, at: Date.now(), list };
  await setPriv("econt_payouts", JSON.stringify(v));
  return v;
}
async function econtPayouts(maxAge: number): Promise<Payouts | null> {
  try {
    const v = JSON.parse((await priv("econt_payouts")) || "null");
    if (v?.v === PAYOUTS_V && v.at && Array.isArray(v.list) && Date.now() - v.at < maxAge) return v;
  } catch (_e) { /* */ }
  const a = await storedAccount("econt");
  if (!a.creds) return null;
  return await keepPayouts(await C.econtPayouts({ courier: "econt", demo: false, creds: a.creds }));
}

// ---------------------------------------------------------------- офисите на Pigeon
/* Менюто с офиси идва от сайта на Pigeon и носи номера от там (code); API-то иска вътрешния им номер (id).
   Списъкът от API-то се пази за едно денонощие; при непознат номер се тегли наново. */
async function pigeonOffices(c: C.Conn, fresh = false): Promise<{ list: C.PigeonOffice[]; at: number }> {
  if (!fresh) {
    try {
      const v = JSON.parse((await priv("pigeon_offices")) || "null");
      if (v?.at && Array.isArray(v.list) && v.list.length && Date.now() - v.at < 24 * 3600000) return v;
    } catch (_e) { /* */ }
  }
  const list = await C.pigeonOfficeList(c);
  const v = { at: Date.now(), list };
  if (list.length) await setPriv("pigeon_offices", JSON.stringify(v));
  return v;
}
const officeLabel = (s: unknown) => String(s ?? "").split(" — ")[0].replace(/^Автомат:\s*/, "").replace(/\s*\(№[^)]*\)\s*$/, "");
async function pigeonOffice(c: C.Conn, code: string, hint: { name?: string; city?: string }, what: string): Promise<C.PigeonOffice> {
  let o = await pigeonOffices(c);
  let hit = C.pigeonMatch(o.list, code, hint);
  if (!hit && Date.now() - o.at > 5 * 60000) { o = await pigeonOffices(c, true); hit = C.pigeonMatch(o.list, code, hint); }
  if (!hit) {
    console.error("pigeon office not matched", JSON.stringify({ code, hint, total: o.list.length, sample: o.list.slice(0, 5) }));
    bad("Pigeon Express не разпозна " + what + " (№ " + code + "). Изберете го отново; ако пак не стане, направете товарителницата в сайта на Pigeon и въведете номера най-долу.");
  }
  return hit!;
}

// ---------------------------------------------------------------- поръчка → товарителница
async function loadOrder(id: unknown) {
  const { data } = await sb.from("orders").select("*").eq("id", String(id ?? "")).maybeSingle();
  if (!data) bad("Поръчката не е намерена.");
  return data!;
}
async function buildJob(order: any, f: any): Promise<{ job: C.Job; env: "live" | "demo"; receiverText: string }> {
  const s = await getSettings();
  const courier = String(f?.courier || order.courier || "");
  const c = await conn(courier);
  if (!s.sender.name || !s.sender.phone) bad("Попълнете името и телефона на подателя в „Настройки на куриерите“.");
  const cs = courier === "econt" ? s.econt : courier === "pigeon" ? s.pigeon : s.speedy;
  const kind = f?.to === "address" ? "address" : "office";
  const receiver = {
    name: cut(f?.name || order.customer_name, 120),
    phone: cut(f?.phone || order.phone, 30),
    email: cut(order.email, 160) || undefined,
    kind: kind as "office" | "address",
    office: kind === "office" ? cut(f?.office, 20) : undefined,
    city: cut(f?.city, 120),
    postCode: cut(f?.postCode, 10) || undefined,
    address: kind === "address" ? cut(f?.address, 300) : undefined,
  };
  if (receiver.name.length < 3) bad("Името на получателя е твърде кратко.");
  if (C.phone(receiver.phone).replace("+", "").length < 6) bad("Невалиден телефон на получателя.");
  const weight = Math.round(num(f?.weight, num(order.weight_kg, 1)) * 100) / 100;
  if (!(weight > 0 && weight <= 70)) bad("Теглото трябва да е между 0,1 и 70 кг.");
  const packs = Math.round(num(f?.packs, 1));
  if (!(packs >= 1 && packs <= 20)) bad("Броят пакети трябва да е между 1 и 20.");
  const cod = Math.round(num(f?.cod, num(order.total, 0)) * 100) / 100;
  if (!(cod >= 0 && cod < 10000)) bad("Невалидна сума за наложен платеж.");
  const job: C.Job = {
    ...c,
    sender: {
      name: s.sender.name, contact: s.sender.contact || undefined, phone: s.sender.phone, email: s.sender.email || undefined,
      kind: cs.from, office: cs.office || undefined,
      city: courier === "econt" ? s.econt.city : undefined, postCode: courier === "econt" ? s.econt.postCode || undefined : undefined,
      address: courier === "econt" ? s.econt.address || undefined : undefined,
    },
    receiver,
    weight, packs, cod,
    contents: cut(f?.contents, 100) || s.contents,
    ref: cut(order.code, 30),
    note: cut(f?.note, 200) || undefined,
    payAfterAccept: f?.payAfterAccept == null ? s.payAfterAccept : !!f.payAfterAccept,
    service: s.speedy.service,
  };
  if (courier === "econt") { job.sms = s.econt.sms; job.fragile = s.econt.fragile; }
  /* в тестов режим акаунтът е на Еконт, не на собственика — неговото споразумение там не важи */
  if (courier === "econt" && !c.demo && cod > 0 && s.econt.payout) {
    job.payout = s.econt.payout;
    const known = (await econtPayouts(24 * 3600000).catch(() => null))?.list.find((p) => p.num === s.econt.payout);
    if (known?.client) job.payoutClient = known.client;
    /* споразумение „по департамент“: Еконт иска опис на стоката към всяка товарителница */
    if (known?.department) job.packing = true;
    job.items = (Array.isArray(order.items) ? order.items : []).map((it: any) => {
      const kg = String(it?.meta ?? "").match(/(\d+(?:[.,]\d+)?)\s*кг/);
      return { name: cut(it?.name, 70) + (kg ? ", " + kg[1] + " кг" : ""), qty: Math.round(num(it?.qty, 1)), price: num(it?.price, 0) };
    });
  }
  if (courier === "pigeon") {
    job.box = { length: cm(f?.length, s.pigeon.length), width: cm(f?.width, s.pigeon.width), height: cm(f?.height, s.pigeon.height) };
    if (job.sender.kind === "office") {
      if (!s.pigeon.office) bad("Не е избран офис на Pigeon Express, от който се изпраща (Настройки на куриерите).");
      job.sender.pigeon = await pigeonOffice(c, s.pigeon.office, { name: officeLabel(s.pigeon.officeName), city: s.pigeon.city }, "офиса, от който изпращате");
    }
    if (kind === "office") {
      if (!receiver.office) bad("Не е избран офис на Pigeon Express за получателя.");
      const label = cut(f?.officeName, 300) || (receiver.office === order.office_code ? String(order.office_name || "") : "");
      job.receiver.pigeon = await pigeonOffice(c, receiver.office!, { name: officeLabel(label), city: receiver.city }, "офиса на получателя");
    }
  }
  const receiverText = kind === "office"
    ? "Офис: " + (cut(f?.officeName, 300) || (receiver.office === order.office_code ? order.office_name : "") || "№ " + receiver.office)
    : "Адрес: " + [receiver.city, receiver.address].filter(Boolean).join(", ");
  return { job, env: c.demo ? "demo" : "live", receiverText: cut(receiverText, 390) };
}

async function setOrderStatus(orderId: string | null, to: string, from: string[]) {
  if (!orderId) return;
  await sb.from("orders").update({ status: to }).eq("id", orderId).in("status", from);
}

// ---------------------------------------------------------------- проследяване
async function refresh(rows: any[]) {
  const s = await getSettings();
  const groups = new Map<string, any[]>();
  for (const r of rows) {
    if (r.manual || r.final || r.cancelled_at || !isCourier(r.courier)) continue;
    const k = r.courier + "|" + r.env;
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const updated: any[] = [], errors: string[] = [];
  for (const [k, list] of groups) {
    const [courier, env] = k.split("|");
    try {
      const c = await conn(courier, env as "live" | "demo");
      const res = await C.track(c, list.map((r) => r.number));
      for (const t of res) {
        const row = list.find((r) => r.number === t.number);
        if (!row) continue;
        if (t.error) { errors.push(NAMES[courier] + " " + row.number + ": " + t.error); continue; }
        const patch: Record<string, unknown> = {
          status: t.status || row.status, status_en: t.statusEn || null, final: t.final, events: t.events.slice(-60),
          tracked_at: new Date().toISOString(),
        };
        if (t.deliveredAt || t.delivered) patch.delivered_at = t.deliveredAt || row.delivered_at || new Date().toISOString();
        if (t.expected) patch.expected_at = t.expected;
        const { data } = await sb.from("shipments").update(patch).eq("id", row.id).select("*").single();
        if (data) updated.push(data);
        if (t.delivered && s.autoStatus) await setOrderStatus(row.order_id, "done", ["shipped", "confirmed", "new"]);
      }
    } catch (e) {
      errors.push(NAMES[courier] + ": " + String((e as Error)?.message ?? e));
    }
  }
  return { updated, errors };
}

// ---------------------------------------------------------------- цена за клиента
/* Формата за поръчка пита без вход за цената на доставката. Отговорите се помнят половин час,
   а запитванията са ограничени — зад тях стои акаунтът на собственика при куриера. */
const PRICE_TTL = 30 * 60000;
const priceCache = new Map<string, { at: number; quote: { price: number; currency: string; lines: C.Line[] } }>();
const calls = new Map<string, number[]>();
function allow(key: string, max: number, ms: number) {
  const now = Date.now();
  if (calls.size > 5000) calls.clear();
  const list = (calls.get(key) || []).filter((t) => now - t < ms);
  const ok = list.length < max;
  if (ok) list.push(now);
  calls.set(key, list);
  return ok;
}

// ---------------------------------------------------------------- действия
type Ctx = { body: any; admin: boolean; ip: string };
const ACTIONS: Record<string, (x: Ctx) => Promise<unknown>> = {
  async settings() {
    const accounts: Record<string, unknown> = {};
    for (const c of COURIERS) {
      const a = await storedAccount(c);
      accounts[c] = { set: !!a.creds, source: a.source, user: a.creds ? masked(a.creds.user) : null };
    }
    let payouts: unknown = { list: [], at: null };
    try { payouts = (await econtPayouts(3600000)) || payouts; }
    catch (e) { payouts = { list: [], at: null, error: String((e as Error)?.message ?? e) }; }
    return { settings: await getSettings(), accounts, econtPayouts: payouts };
  },

  async save_settings({ body }) {
    const s = cleanSettings(body.settings);
    const old = await getSettings();
    if (!body.settings?.pigeon) s.pigeon = old.pigeon;   // стара отворена страница на панела не знае за Pigeon
    if (body.settings?.econt?.sms === undefined) { s.econt.sms = old.econt.sms; s.econt.fragile = old.econt.fragile; }   // …нито за SMS и „чупливо“
    if (body.settings?.econt?.payout === undefined) { s.econt.payout = old.econt.payout; s.econt.payoutName = old.econt.payoutName; }   // …нито за изплащането
    await setPriv("courier_settings", JSON.stringify(s));
    return { settings: s };
  },

  /* проверява акаунта при куриера и чак тогава го записва */
  async save_account({ body }) {
    const courier = String(body.courier);
    if (!isCourier(courier)) bad("Непознат куриер.");
    /* ключът и секретът на Pigeon често се копират от имейла с интервали и нов ред по средата */
    const tidy = (v: unknown, n: number) => (courier === "pigeon" ? String(v ?? "").replace(/\s+/g, "") : String(v ?? "")).slice(0, n);
    const user = courier === "pigeon" ? tidy(body.user, 120) : cut(body.user, 120), pass = tidy(body.pass, 200);
    if (!user && !pass) {
      await sb.from("app_private").delete().eq("key", "courier_account_" + courier);
      if (courier === "econt") await sb.from("app_private").delete().eq("key", "econt_payouts");
      return { removed: true };
    }
    if (!user || !pass) bad(courier === "pigeon" ? "Въведете и API ключа, и API секрета." : "Въведете и потребител, и парола.");
    const acc = await C.account({ courier: courier as C.Courier, demo: false, creds: { user, pass } });
    await setPriv("courier_account_" + courier, JSON.stringify({ user, pass }));
    if (courier === "pigeon") await sb.from("app_private").delete().eq("key", "pigeon_offices");   // друг акаунт → списъкът се тегли наново
    if (courier === "econt") {
      await keepPayouts(acc.payouts || []);
      const s = await getSettings();
      s.econt.demo = false;                    // истински акаунт → истински товарителници
      if (s.econt.payout && !(acc.payouts || []).some((p) => p.num === s.econt.payout)) { s.econt.payout = ""; s.econt.payoutName = ""; }   // друг акаунт → друго споразумение
      await setPriv("courier_settings", JSON.stringify(s));
    }
    return { account: acc };
  },

  async test({ body }) {
    const c = await conn(String(body.courier));
    const account = await C.account(c);
    if (c.courier === "econt" && !c.demo) await keepPayouts(account.payouts || []);
    return { account, demo: !!c.demo };
  },

  async quote({ body }) {
    const order = await loadOrder(body.order_id);
    const { job, env } = await buildJob(order, body.form || {});
    return { quote: await C.quote(job), env };
  },

  async create({ body }) {
    const order = await loadOrder(body.order_id);
    const { data: active } = await sb.from("shipments").select("id, number").eq("order_id", order.id).is("cancelled_at", null);
    if ((active || []).length && !body.again) bad("Поръчката вече има товарителница № " + active![0].number + ". Анулирайте я или потвърдете нова.");
    const { job, env, receiverText } = await buildJob(order, body.form || {});
    const l = await C.create(job);
    const row = {
      order_id: order.id, courier: job.courier, env, number: l.number, parcels: l.parcels, receiver: receiverText,
      cod_amount: job.cod, price: l.price, currency: l.currency, weight_kg: job.weight, packs: job.packs,
      pdf_url: l.pdfUrl, status: "Създадена", expected_at: l.expected, events: [], tracked_at: new Date().toISOString(),
    };
    const { data, error } = await sb.from("shipments").insert(row).select("*").single();
    if (error) bad("Товарителница № " + l.number + " е създадена при куриера, но не се записа тук: " + error.message);
    if ((await getSettings()).autoStatus) await setOrderStatus(order.id, "shipped", ["new", "confirmed"]);
    return { shipment: data };
  },

  /* номер от товарителница, направена другаде (напр. в сайта на куриера) */
  async manual({ body }) {
    const order = await loadOrder(body.order_id);
    const courier = String(body.courier || order.courier || "");
    if (!NAMES[courier]) bad("Изберете куриер.");
    const number = cut(body.number, 40).replace(/\s+/g, "");
    if (!/^[A-Za-z0-9-]{5,40}$/.test(number)) bad("Невалиден номер на товарителница.");
    const { data, error } = await sb.from("shipments").insert({
      order_id: order.id, courier, env: "live", manual: true, number, parcels: [number], status: "Въведена ръчно",
      cod_amount: num(order.total, 0), weight_kg: order.weight_kg, receiver: cut(order.office_name || [order.city, order.address].filter(Boolean).join(", "), 390) || null,
    }).select("*").single();
    if (error) bad(error.message);
    if ((await getSettings()).autoStatus) await setOrderStatus(order.id, "shipped", ["new", "confirmed"]);
    return { shipment: data };
  },

  async cancel({ body }) {
    const { data: row } = await sb.from("shipments").select("*").eq("id", String(body.id ?? "")).maybeSingle();
    if (!row) bad("Пратката не е намерена.");
    if (row.cancelled_at) return { shipment: row };
    if (!row.manual) {
      if (row.final) bad("Пратката вече е приключила и не може да се анулира.");
      await C.cancel(await conn(row.courier, row.env), row.number);
    }
    const { data } = await sb.from("shipments").update({ cancelled_at: new Date().toISOString(), status: "Анулирана", final: true })
      .eq("id", row.id).select("*").single();
    if (row.order_id) {
      const { data: left } = await sb.from("shipments").select("id").eq("order_id", row.order_id).is("cancelled_at", null);
      if (!(left || []).length) await setOrderStatus(row.order_id, "confirmed", ["shipped"]);
    }
    return { shipment: data };
  },

  async pdf({ body }) {
    const { data: row } = await sb.from("shipments").select("*").eq("id", String(body.id ?? "")).maybeSingle();
    if (!row) bad("Пратката не е намерена.");
    if (row.manual) bad("Етикетът на ръчно въведена пратка е в системата на куриера.");
    if (row.courier === "econt") {
      if (!row.pdf_url) bad("Еконт не е върнал адрес на етикета.");
      return { url: row.pdf_url };
    }
    const s = await getSettings();
    const paper = body.paper === "A4" || body.paper === "A6" ? body.paper : s.paper;
    const bytes = await C.pdf(await conn(row.courier, row.env), row.number, row.parcels || [], paper);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { pdf: btoa(bin), name: "tovaritelnica-" + row.number + ".pdf" };
  },

  /* без вход: точната цена на доставката за формата за поръчка. Смята я куриерът с акаунта на собственика,
     по същия начин, по който после се прави товарителницата (с наложения платеж). Само изчисление — нищо не се създава. */
  async price({ body, ip }) {
    const courier = String(body.courier || "");
    if (!isCourier(courier)) bad("Непознат куриер.");
    const to = body.to === "address" ? "address" : "office";
    const weight = Math.round(num(body.weight, 0) * 10) / 10;
    const cod = Math.round(num(body.cod, 0) * 100) / 100;
    const f = {
      courier, to, weight, cod, packs: 1,
      office: cut(body.office, 20), officeName: cut(body.officeName, 300), city: cut(body.city, 120), postCode: cut(body.postCode, 10),
      address: to === "address" ? cut(body.address, 300) || "център" : "",     // цената не зависи от улицата
    };
    if (to === "office" ? !f.office : !f.city) bad("Изберете офис или населено място.");
    const key = [courier, to, to === "office" ? f.office : f.city.toLowerCase() + "/" + f.postCode, weight, cod].join("|");
    const hit = priceCache.get(key);
    if (hit && Date.now() - hit.at < PRICE_TTL) return { quote: hit.quote };
    if (!allow("ip:" + ip, 40, 10 * 60000) || !allow("all", 400, 10 * 60000)) bad("Твърде много запитвания. Опитайте пак след малко.");
    const order = { customer_name: "Клиент на сайта", phone: "0888000000", email: null, weight_kg: weight, total: cod, code: "", courier };
    const { job } = await buildJob(order, f);
    const q = await C.quote(job);
    const quote = { price: q.price, currency: q.currency, lines: q.lines };
    if (priceCache.size > 2000) priceCache.clear();
    priceCache.set(key, { at: Date.now(), quote });
    return { quote };
  },

  /* без вход: обновява всички активни пратки, най-много веднъж на 20 минути (вика се и по график) */
  async track({ body, admin }) {
    let q = sb.from("shipments").select("*").eq("manual", false).eq("final", false).is("cancelled_at", null)
      .gte("created_at", new Date(Date.now() - 60 * 86400000).toISOString());
    const ids = Array.isArray(body.ids) ? body.ids.map(String).slice(0, 200) : null;
    if (admin && ids?.length) q = q.in("id", ids);
    else {
      const last = await priv("shipments_tracked_at");
      const gap = admin ? 2 * 60000 : 20 * 60000;
      if (last && Date.now() - Date.parse(last) < gap) return { skipped: "обновено скоро", at: last, updated: [] };
      await setPriv("shipments_tracked_at", new Date().toISOString());
      await econtPayouts(24 * 3600000).catch(() => null);   // списъкът със споразумения да е пресен и без отворен панел
    }
    const { data: rows } = await q.limit(500);
    return await refresh(rows || []);
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Само POST." }, 405);
  let body: any = {};
  try { body = await req.json(); } catch (_e) { body = {}; }
  const action = String(body.action || "");
  const fn = ACTIONS[action];
  if (!fn) return json({ error: "Непознато действие." }, 400);
  try {
    const admin = await isAdmin(req);
    if (!admin && action !== "track" && action !== "price") return json({ error: "Нужен е вход на администратор." }, 401);
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "?";
    return json({ ok: true, ...(await fn({ body, admin, ip }) as object) });
  } catch (e) {
    const known = e instanceof Bad || e instanceof C.CourierError;
    if (!known) console.error(e);
    return json({ error: known ? (e as Error).message : "Грешка във функцията: " + String((e as Error)?.message ?? e) }, 400);
  }
});
