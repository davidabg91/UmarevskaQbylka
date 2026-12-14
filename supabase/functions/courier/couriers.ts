// Връзка с куриерите — Еконт, Спиди и Pigeon Express. Само заявките към тях; базата и правата са в index.ts.
//
// Еконт:  https://ee.econt.com/services/  — JSON: POST {адрес}/{Услуга.метод}.json, Basic auth с акаунта от e-Econt.
//         Тестова система: https://demo.econt.com/ee/services/ (товарителниците там не са истински).
// Спиди:  https://api.speedy.bg/v1/       — JSON: POST {адрес}/{метод}, потребител и парола в тялото на всяка заявка.
// Pigeon: https://api.pigeonexpress.com/v1/ — REST; API ключ и секрет в заглавията X-API-Key / X-API-Secret
//         (в Creds: user = ключ, pass = секрет). Описание: https://api-docs.pigeonexpress.com/
//
// Пише се само с типове, които Node може да прескочи (--experimental-strip-types), за да се тества и локално.

export type Courier = "econt" | "speedy" | "pigeon";
export type Creds = { user: string; pass: string };
export type Conn = { courier: Courier; creds: Creds; demo?: boolean };
export type Party = { name: string; phone: string; email?: string; contact?: string };
export type PigeonOffice = { id: number; code: string; name: string; city: string; type: string };
export type Place = {
  kind: "office" | "address"; office?: string; city?: string; postCode?: string; address?: string;
  pigeon?: PigeonOffice;    // офисът в номенклатурата на Pigeon (намира го index.ts)
};
export type Job = Conn & {
  sender: Party & Place;
  receiver: Party & Place;
  weight: number;
  packs: number;
  contents: string;
  cod: number;              // наложен платеж (0 = без)
  ref: string;              // номер на поръчката
  note?: string;
  payAfterAccept?: boolean; // преглед преди плащане
  service?: number;         // услуга на Спиди (505 = стандарт)
  box?: { length: number; width: number; height: number };   // размер на един пакет в см (Pigeon го изисква)
  payout?: string;          // Еконт: № на споразумението, по което се изплаща наложеният платеж (напр. по банка)
  payoutClient?: string;    // …и името на клиента по него: Еконт отказва, ако подателят не се казва точно така
  packing?: boolean;        // Еконт: споразумението е „по департамент“ → към товарителницата върви опис на стоката
  items?: Item[];           // стоката от поръчката (за описа)
  sms?: boolean;            // Еконт: SMS известяване на получателя (платена услуга, плаща я получателят с доставката)
  fragile?: boolean;        // Еконт: пратката е чуплива — пише се в съдържанието (в API-то няма отделно поле)
};
export type Item = { name: string; qty: number; price: number };   // price = цена за един брой
export type Line = { text: string; price: number };
export type Quote = { price: number; currency: string; lines: Line[]; expected: string | null };
export type Label = Omit<Quote, "price"> & { price: number | null; number: string; parcels: string[]; pdfUrl: string | null };
export type Event = { time: string; text: string; place: string };
export type Track = {
  number: string; status: string; statusEn: string; final: boolean; delivered: boolean;
  deliveredAt: string | null; expected: string | null; events: Event[]; error?: string;
};
/* споразумение с Еконт за изплащане на наложения платеж (в офис, на адрес или по банка) */
export type Payout = { num: string; method: string; moneyTransfer: boolean; text: string; client: string; department: number };
export type Account = { name: string; details: string[]; services?: { id: number; name: string }[]; payouts?: Payout[] };

export class CourierError extends Error {}
const fail = (msg: string): never => { throw new CourierError(msg); };

const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/^(гр\.|с\.|град|село)\s*/, "").replace(/\s+/g, " ");
const iso = (v: unknown): string | null => {
  if (v == null || v === "") return null;
  /* Спиди праща „2026-11-29T10:12:00+0200“ — часовата зона се пише с двоеточие, за да я разчете всеки браузър */
  const d = typeof v === "number" ? new Date(v) : new Date(String(v).replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return isNaN(d.getTime()) ? null : d.toISOString();
};
const round2 = (n: unknown) => Math.round(Number(n || 0) * 100) / 100;
/* телефон: само цифри, по желание + отпред (така го искат и двамата куриери) */
export const phone = (p: unknown) => {
  const s = String(p ?? "").trim();
  const d = s.replace(/[^\d]/g, "");
  return (s.startsWith("+") ? "+" : "") + d;
};
const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

// ============================================================================ Еконт
const ECONT_LIVE = "https://ee.econt.com/services/";
const ECONT_DEMO = "https://demo.econt.com/ee/services/";

/* съобщенията на Еконт идват вложени: { message, innerErrors: [{ message, innerErrors }] } */
function econtMessage(e: any): string {
  const out: string[] = [];
  const walk = (x: any) => {
    if (!x) return;
    const m = cut(x.message, 300);
    if (m && !out.includes(m)) out.push(m);
    (x.innerErrors || []).forEach(walk);
  };
  walk(e);
  return out.join(" · ") || "Еконт върна грешка.";
}
async function econt(c: Conn, path: string, body: unknown, auth = true): Promise<any> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) headers.Authorization = "Basic " + b64(c.creds.user + ":" + c.creds.pass);
  let res: Response;
  try {
    res = await fetch((c.demo ? ECONT_DEMO : ECONT_LIVE) + path, {
      method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
    });
  } catch (_e) {
    return fail("Няма връзка със сървъра на Еконт. Опитайте пак след малко.");
  }
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch (_e) { /* не е JSON */ }
  if (!res.ok || (data && data.type && data.message && !data.label && !data.results && !data.shipmentStatuses)) {
    if (res.status === 401 || data?.type === "ExAccessDenied") fail("Еконт не прие потребителя или паролата.");
    fail(data ? econtMessage(data) : "Еконт върна грешка " + res.status + ".");
  }
  return data ?? {};
}

type EcontCity = { name: string; postCode: string; region: string };
let econtCities: Promise<EcontCity[]> | null = null;
function econtCityList(c: Conn) {
  if (!econtCities) {
    econtCities = econt({ ...c, demo: false }, "Nomenclatures/NomenclaturesService.getCities.json", { countryCode: "BGR" }, false)
      .then((d) => (d.cities || []).filter((x: any) => x.name && x.postCode)
        .map((x: any) => ({ name: String(x.name), postCode: String(x.postCode), region: String(x.regionName || "") })))
      .catch((e) => { econtCities = null; throw e; });
  }
  return econtCities;
}
/* населеното място по име (и пощенски код, ако е даден) — Еконт иска име + пощенски код */
async function econtCity(c: Conn, p: Place) {
  const name = norm(p.city);
  if (!name) fail("Липсва населено място.");
  const list = await econtCityList(c);
  let hits = list.filter((x) => norm(x.name) === name);
  if (p.postCode) {
    const byCode = hits.filter((x) => x.postCode === String(p.postCode).trim());
    if (byCode.length) hits = byCode;
    else if (!hits.length) hits = list.filter((x) => x.postCode === String(p.postCode).trim());
  }
  if (!hits.length) fail("Еконт не познава населено място „" + cut(p.city, 60) + "“. Проверете името или въведете пощенски код.");
  const codes = Array.from(new Set(hits.map((x) => x.postCode)));
  if (codes.length > 1 && !p.postCode) {
    fail("Има няколко населени места „" + hits[0].name + "“ (" + hits.slice(0, 4).map((x) => "обл. " + x.region + ", п.к. " + x.postCode).join("; ") +
      "). Въведете пощенския код.");
  }
  return { country: { code3: "BGR" }, name: hits[0].name, postCode: p.postCode ? String(p.postCode).trim() : hits[0].postCode };
}

async function econtLabel(job: Job) {
  const s = job.sender, r = job.receiver;
  const label: Record<string, unknown> = {
    senderClient: { name: cut(s.name, 120), phones: [phone(s.phone)] },
    receiverClient: { name: cut(r.name, 120), phones: [phone(r.phone)] },
    packCount: job.packs,
    shipmentType: "PACK",
    weight: job.weight,
    shipmentDescription: econtContents(job),
    orderNumber: cut(job.ref, 30),
    paymentReceiverMethod: "cash",             // доставката се плаща от получателя
  };
  /* при фирма Еконт иска и упълномощено лице */
  if (s.contact) label.senderAgent = { name: cut(s.contact, 120), phones: [phone(s.phone)] };
  if (s.email) label.senderClient = { ...(label.senderClient as object), email: cut(s.email, 160) };
  if (s.kind === "office") {
    if (!s.office) fail("Не е избран офис на Еконт, от който се изпраща (Настройки на куриерите).");
    label.senderOfficeCode = String(s.office);
  } else {
    if (!s.address) fail("Липсва адресът, от който се изпраща (Настройки на куриерите).");
    label.senderAddress = { city: await econtCity(job, s), fullAddress: cut(s.address, 300) };
  }
  if (r.kind === "office") {
    if (!r.office) fail("Не е избран офис на Еконт за получателя.");
    label.receiverOfficeCode = String(r.office);
  } else {
    if (!r.address) fail("Липсва адресът на получателя.");
    label.receiverAddress = { city: await econtCity(job, r), fullAddress: cut(r.address, 300) };
    label.holidayDeliveryDay = "workday";       // до адрес: в почивен ден не се доставя
  }
  const services: Record<string, unknown> = {};
  if (job.cod > 0) {
    Object.assign(services, { cdAmount: round2(job.cod), cdType: "get", cdCurrency: "EUR" });
    /* без споразумение Еконт изплаща по подразбиране (на каса) и в офиса поправят товарителницата на ръка */
    if (job.payout) {
      services.cdPayOptionsTemplate = job.payout;
      /* „Клиент със споразумение за НП № … не се казва …“ — подателят трябва да е клиентът по споразумението */
      if (job.payoutClient) label.senderClient = { ...(label.senderClient as object), name: cut(job.payoutClient, 120) };
      /* „Необходимо е да въведете данни за фактура или опис за споразумение по департамент“ */
      if (job.packing) Object.assign(label, { packingListType: "digital", packingList: econtPackingList(job) });
    }
  }
  if (job.sms) services.smsNotification = true;   // „SMS известяване“ — услуга по тарифата на Еконт
  if (Object.keys(services).length) label.services = services;
  if (job.payAfterAccept) label.payAfterAccept = true;
  return label;
}
/* Съдържанието, както излиза на етикета. В API-то на Еконт няма поле „чупливо“ (има само keepUpright — „не накланяй“),
   затова бележката е в описанието: то се печата на товарителницата и се вижда в системата им. */
export function econtContents(job: Job) {
  const text = cut(job.contents, 100) || "Ябълки";
  return job.fragile && !/чуплив/i.test(text) ? cut("ЧУПЛИВО! " + text, 100) : text;
}
/* Опис на стоката. При споразумение „по департамент“ Еконт приема парите от името на търговеца и иска да знае
   какво се продава: фактура или опис. Всеки ред е с брой 1 и цялата си сума (количеството е в текста), така че
   сборът на редовете е точно наложеният платеж — и при отстъпка, и ако сумата е променена на ръка. */
export function econtPackingList(job: Job) {
  const cod = round2(job.cod);
  let rows = (job.items || []).filter((i) => i && i.qty > 0 && i.price > 0)
    .map((i) => ({ text: cut(cut(i.name, 80) + (i.qty > 1 ? " × " + i.qty : ""), 100), sum: round2(i.qty * i.price) }))
    .filter((r) => r.text && r.sum > 0);
  if (!rows.length) rows = [{ text: cut(job.contents, 100) || "Ябълки", sum: cod }];
  const total = round2(rows.reduce((a, r) => a + r.sum, 0));
  if (total > cod) {                              // отстъпка: разпределя се по редовете
    rows.forEach((r) => { r.sum = round2((r.sum * cod) / total); });
    const big = rows.reduce((a, r) => (r.sum > a.sum ? r : a), rows[0]);
    big.sum = round2(big.sum + cod - rows.reduce((a, r) => a + r.sum, 0));
  } else if (total < cod) {
    rows.push({ text: "Други", sum: round2(cod - total) });
  }
  rows = rows.filter((r) => r.sum > 0);
  /* теглото на пратката, разделено според стойността на редовете */
  const w = rows.map((r) => Math.max(0.01, round2((job.weight * r.sum) / (cod || 1))));
  const top = w.indexOf(Math.max(...w));
  w[top] = Math.max(0.01, round2(w[top] + job.weight - w.reduce((a, x) => a + x, 0)));
  return rows.map((r, i) => ({ inventoryNum: String(i + 1), description: r.text, weight: w[i], count: 1, price: r.sum }));
}
function econtQuote(l: any): Quote {
  if (!l || typeof l.totalPrice !== "number") fail("Еконт не върна цена.");
  return {
    price: round2(l.totalPrice),
    currency: String(l.currency || "EUR"),
    lines: (l.services || []).map((x: any) => ({ text: cut(x.description, 120), price: round2(x.price) })),
    expected: iso(l.expectedDeliveryDate),
  };
}
const https = (u: unknown) => (u ? String(u).replace(/^http:\/\//i, "https://") : null);

/* Споразуменията за изплащане на наложения платеж от профила в Еконт (ProfileService.getClientProfiles → cdPayOptions).
   Банковата сметка се показва само с последните 4 знака — цялата не излиза от Еконт. */
const WEEK: Record<string, string> = { monday: "пн", tuesday: "вт", wednesday: "ср", thursday: "чт", friday: "пт", saturday: "сб", sunday: "нд" };
function econtPayoutList(profiles: any[]): Payout[] {
  const out: Payout[] = [];
  for (const p of profiles || []) {
    for (const o of p?.cdPayOptions || []) {
      const num = cut(o?.num, 40);
      if (!num || out.some((x) => x.num === num)) continue;
      const method = String(o.method || "").toLowerCase();
      const iban = String(o.IBAN || "").replace(/\s+/g, "");
      const week = (o.payWeekdays || []).map((d: unknown) => WEEK[String(d).toLowerCase()] || "").filter(Boolean);
      const dates = (o.payDays || []).map((d: unknown) => Math.round(Number(d))).filter((d: number) => d >= 1 && d <= 31);
      let text = method === "bank" ? "По банка" + (iban.length >= 8 ? " — сметка …" + iban.slice(-4) : "")
        : method === "office" ? "На каса в офис на Еконт" + (o.officeCode ? " № " + cut(o.officeCode, 10) : "")
        : method === "door" || method === "address" ? "На адрес" + (o.address?.city?.name ? " — " + cut(o.address.city.name, 60) : "")
        : "Друг начин" + (method ? " (" + cut(method, 20) + ")" : "");
      if (method === "bank" && week.length) text += week.length >= 5 ? ", всеки работен ден" : ", в " + week.join(", ");
      else if (method === "bank" && dates.length) text += ", на " + dates.join(", ") + " число";
      if (o.moneyTransfer) text += " (пощенски паричен превод)";
      out.push({
        num, method, moneyTransfer: !!o.moneyTransfer, text: cut(text + " · споразумение № " + num, 200),
        client: cut(o.client?.name || p?.client?.name, 120),
        department: Math.max(0, Math.round(Number(o.departamentNum ?? o.departmentNum) || 0)),   // в API-то е „departamentNum“
      });
    }
  }
  return out;
}
export async function econtPayouts(c: Conn): Promise<Payout[]> {
  const d = await econt({ ...c, demo: false }, "Profile/ProfileService.getClientProfiles.json", {});
  return econtPayoutList(d.profiles || []);
}

const ECONT_FINAL = /^(delivered|cancelled|returned)/i;
function econtTrack(st: any): Track {
  const en = String(st.shortDeliveryStatusEn || "");
  const events: Event[] = (st.trackingEvents || []).map((e: any) => ({
    time: iso(e.time) || "",
    text: cut(e.destinationDetails || e.destinationType, 200),
    place: cut([e.officeName, e.cityName].filter(Boolean).join(", "), 160),
  })).filter((e: Event) => e.time || e.text);
  const delivered = /^delivered$/i.test(en);
  return {
    number: String(st.shipmentNumber),
    status: cut(st.shortDeliveryStatus || (events.length ? events[events.length - 1].text : "Подготвена в eEcont"), 190),
    statusEn: cut(en, 190),
    final: ECONT_FINAL.test(en),
    delivered,
    deliveredAt: delivered ? iso(st.deliveryTime) : null,
    expected: iso(st.expectedDeliveryDate),
    events,
  };
}

// ============================================================================ Спиди
const SPEEDY = "https://api.speedy.bg/v1/";

async function speedyRaw(c: Conn, path: string, body: Record<string, unknown>): Promise<Response> {
  try {
    return await fetch(SPEEDY + path, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ userName: c.creds.user, password: c.creds.pass, language: "BG", ...body }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (_e) {
    return fail("Няма връзка със сървъра на Спиди. Опитайте пак след малко.");
  }
}
function speedyMessage(e: any) {
  const m = cut(e?.message, 300).replace(/\s*\([A-Z0-9]{20,}\)\s*$/, "");
  if (/login|password|парола|потребител/i.test(m)) return "Спиди не прие потребителя или паролата" + (m ? " (" + m + ")" : "") + ".";
  return (m || "Спиди върна грешка.") + (e?.context ? " [" + cut(e.context, 80) + "]" : "");
}
async function speedy(c: Conn, path: string, body: Record<string, unknown>): Promise<any> {
  const res = await speedyRaw(c, path, body);
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch (_e) { /* не е JSON */ }
  if (!data) fail("Спиди върна неочакван отговор (" + res.status + ").");
  if (data.error) fail(speedyMessage(data.error));
  return data;
}
/* населеното място в номенклатурата на Спиди → siteId */
async function speedySite(c: Conn, p: Place): Promise<number> {
  const name = norm(p.city);
  if (!name) fail("Липсва населено място.");
  const q: Record<string, unknown> = { countryId: 100, name: cut(String(p.city).replace(/^(гр\.|с\.)\s*/i, ""), 50) };
  if (p.postCode) q.postCode = String(p.postCode).trim();
  const d = await speedy(c, "location/site", q);
  const sites: any[] = d.sites || [];
  let hits = sites.filter((x) => norm(x.name) === name);
  if (!hits.length && p.postCode) hits = sites;
  if (!hits.length) fail("Спиди не познава населено място „" + cut(p.city, 60) + "“. Проверете името или въведете пощенски код.");
  if (hits.length > 1 && !p.postCode) {
    fail("Има няколко населени места „" + hits[0].name + "“ (" + hits.slice(0, 4).map((x) => "обл. " + x.region + (x.postCode ? ", п.к. " + x.postCode : "")).join("; ") +
      "). Въведете пощенския код.");
  }
  return Number(hits[0].id);
}
const ownId = new Map<string, Promise<number>>();
function speedyOwnId(c: Conn) {
  if (!ownId.has(c.creds.user)) {
    ownId.set(c.creds.user, speedy(c, "client", {}).then((d) => Number(d.clientId)).catch((e) => { ownId.delete(c.creds.user); throw e; }));
  }
  return ownId.get(c.creds.user)!;
}
function speedyServices(job: Job) {
  const id = job.service || 505;
  const add: Record<string, unknown> = {};
  if (job.cod > 0) add.cod = { amount: round2(job.cod), processingType: "CASH" };
  if (job.payAfterAccept) add.obpd = { option: "OPEN", returnShipmentServiceId: id, returnShipmentPayer: "SENDER" };
  return { id, add };
}
function speedyQuote(price: any, deadline: unknown): Quote {
  if (!price || typeof price.total !== "number") fail("Спиди не върна цена.");
  const NAMES: Record<string, string> = {
    net: "Куриерска услуга", codPremium: "Такса наложен платеж", obpdPremium: "Преглед / тест преди плащане",
    addrDeliverySurcharge: "Доставка до адрес", addrPickupSurcharge: "Вземане от адрес", fuelSurcharge: "Горивна добавка",
    insurancePremium: "Обявена стойност", discount: "Отстъпка",
  };
  /* редовете идват без ДДС — показват се с ДДС, както е и общата сума */
  const lines: Line[] = Object.entries(price.details || {})
    .filter(([_k, v]: [string, any]) => v && typeof v.amount === "number" && v.amount !== 0)
    .map(([k, v]: [string, any]) => ({ text: NAMES[k] || k, price: round2(v.amount * (1 + (Number(v.vatPercent) || 0))) }));
  return { price: round2(price.total), currency: String(price.currency || "EUR"), lines, expected: iso(deadline) };
}
const SPEEDY_FINAL = new Set([-14, 124, 125, 127, 128, 129]);

// ============================================================================ Pigeon Express
const PIGEON = "https://api.pigeonexpress.com/v1/";

/* { success:false, message, errors: { поле: [съобщения] } } */
function pigeonMessage(d: any, status: number): string {
  if (status === 401) return "Pigeon Express не прие API ключа или секрета.";
  if (status === 409) return "Pigeon Express още обработва същата заявка. Изчакайте няколко секунди и опитайте пак.";
  if (status === 429) return "Твърде много заявки към Pigeon Express. Изчакайте минута.";
  const m = cut(d?.message, 300);
  const fields = d?.errors && !Array.isArray(d.errors)
    ? Object.values(d.errors).flat().map((x) => cut(x, 200)).filter(Boolean).slice(0, 4) : [];
  return (fields.length ? fields.join(" · ") : m) || "Pigeon Express върна грешка " + status + ".";
}
async function pigeonRaw(c: Conn, method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { "Accept": "application/json", "X-API-Key": c.creds.user, "X-API-Secret": c.creds.pass };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    return await fetch(PIGEON + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000),
    });
  } catch (_e) {
    return fail("Няма връзка със сървъра на Pigeon Express. Опитайте пак след малко.");
  }
}
async function pigeon(c: Conn, method: "GET" | "POST", path: string, body?: unknown): Promise<any> {
  const res = await pigeonRaw(c, method, path, body);
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch (_e) { /* не е JSON */ }
  if (!res.ok || !data || data.success === false) fail(pigeonMessage(data, res.status));
  return data;
}

/* всички офиси и автомати — за да се намери вътрешният номер (id) по номера от сайта им (code) */
export async function pigeonOfficeList(c: Conn): Promise<PigeonOffice[]> {
  const pick = (d: any): PigeonOffice[] => (d.data || []).filter((o: any) => o && o.id != null).map((o: any) => ({
    id: Number(o.id), code: String(o.code ?? ""), name: cut(o.name, 120), city: cut(o.city?.name, 80), type: o.type === "locker" ? "locker" : "office",
  }));
  const first = await pigeon(c, "GET", "offices?per_page=100&page=1");
  let out = pick(first);
  const pages = Math.min(60, Number(first.meta?.last_page) || 1);
  for (let p = 2; p <= pages; p += 5) {
    const batch = await Promise.all(Array.from({ length: Math.min(5, pages - p + 1) }, (_x, k) => pigeon(c, "GET", "offices?per_page=100&page=" + (p + k))));
    for (const b of batch) out = out.concat(pick(b));
  }
  return out;
}
const lastDigits = (s: unknown) => ((String(s ?? "").match(/\d+/g) || []).pop() || "").replace(/^0+(?=\d)/, "");
/* нашият списък е от сайта на Pigeon: номерът там е „code“ (напр. 098); при съмнение решават градът и името */
export function pigeonMatch(list: PigeonOffice[], code: string, hint: { name?: string; city?: string }): PigeonOffice | null {
  const want = String(code ?? "").trim();
  if (!want) return null;
  const city = norm(hint.city), name = norm(hint.name);
  const named = (o: PigeonOffice) => { const n = norm(o.name); return !!name && !!n && (name.includes(n) || n.includes(name)); };
  const narrow = (hits: PigeonOffice[]) => {
    if (hits.length < 2) return hits;
    const byCity = city ? hits.filter((o) => norm(o.city) === city) : [];
    if (byCity.length === 1) return byCity;
    const pool = byCity.length ? byCity : hits;
    const byName = pool.filter(named);
    return byName.length ? byName : pool;
  };
  let hits = narrow(list.filter((o) => o.code === want));
  if (hits.length !== 1) { const d = lastDigits(want); hits = narrow(list.filter((o) => !!d && lastDigits(o.code) === d)); }
  if (hits.length !== 1 && name) hits = list.filter((o) => (!city || norm(o.city) === city) && named(o));
  return hits.length === 1 ? hits[0] : null;
}

/* населеното място в номенклатурата на Pigeon → city_id */
async function pigeonCity(c: Conn, p: Place): Promise<{ city_id: number; postal_code?: string }> {
  const name = norm(p.city);
  if (!name) fail("Липсва населено място.");
  const code = p.postCode ? String(p.postCode).trim() : "";
  const d = await pigeon(c, "GET", "cities?per_page=100&name=" + encodeURIComponent(cut(String(p.city).replace(/^(гр\.|с\.|град|село)\s*/i, ""), 60)));
  let hits: any[] = (d.data || []).filter((x: any) => norm(x.name) === name);
  if (code) {
    const byCode = hits.filter((x) => String(x.postal_code || "") === code);
    if (byCode.length) hits = byCode;
    else if (!hits.length) hits = (await pigeon(c, "GET", "cities?per_page=100&postal_code=" + encodeURIComponent(code))).data || [];
  }
  if (!hits.length) fail("Pigeon Express не познава населено място „" + cut(p.city, 60) + "“. Проверете името или въведете пощенски код.");
  if (hits.length > 1 && !code) {
    fail("Има няколко населени места „" + hits[0].name + "“ (" + hits.slice(0, 4).map((x) => "обл. " + x.district + (x.postal_code ? ", п.к. " + x.postal_code : "")).join("; ") +
      "). Въведете пощенския код.");
  }
  return { city_id: Number(hits[0].id), postal_code: code || (hits[0].postal_code ? String(hits[0].postal_code) : undefined) };
}
/* адресът от профила в Pigeon, от който куриерът взима пратките */
const pigeonHome = new Map<string, Promise<any>>();
function pigeonDefaultAddress(c: Conn): Promise<any> {
  const k = c.creds.user;
  if (!pigeonHome.has(k)) {
    pigeonHome.set(k, pigeon(c, "GET", "addresses").then((d) => {
      const list: any[] = d.data || [];
      const a = list.find((x) => x.is_default) || list[0];
      if (!a) fail("В профила ви в Pigeon Express няма запазен адрес. Добавете адрес там или изберете „Офис на куриера“ в Настройки на куриерите.");
      return a;
    }).catch((e) => { pigeonHome.delete(k); throw e; }));
  }
  return pigeonHome.get(k)!;
}
/* общото между „изчисли“ и „създай“: откъде, докъде, пакети, услуги */
async function pigeonBody(job: Job, full: boolean): Promise<Record<string, unknown>> {
  const s = job.sender, r = job.receiver;
  const body: Record<string, unknown> = { service_type: "standard", who_pays: "receiver" };
  if (s.kind === "office") {
    if (!s.pigeon) fail("Не е избран офис на Pigeon Express, от който се изпраща (Настройки на куриерите).");
    body.pickup_type = s.pigeon!.type === "locker" ? "locker" : "office";
    body.pickup_office_id = s.pigeon!.id;
  } else {
    const a = await pigeonDefaultAddress(job);
    body.pickup_type = "address";
    if (full) body.sender_address_id = Number(a.id);
    else {
      body.pickup_address = {
        city_id: a.address?.city_id, street_id: a.address?.street_id ?? undefined,
        street_number: a.address?.street_number ?? undefined, postal_code: a.address?.postal_code ?? undefined,
      };
    }
  }
  if (r.kind === "office") {
    if (!r.pigeon) fail("Не е избран офис на Pigeon Express за получателя.");
    body.delivery_type = r.pigeon!.type === "locker" ? "locker" : "office";
    body.delivery_office_id = r.pigeon!.id;
  } else {
    if (full && cut(r.address, 500).length < 3) fail("Липсва адресът на получателя.");
    const city = await pigeonCity(job, r);
    body.delivery_type = "address";
    body.delivery_address = full
      ? { ...city, additional_info: cut(r.address, 500), contact_name: cut(r.name, 255), contact_phone: phone(r.phone) }
      : city;
  }
  const b = job.box || { length: 40, width: 30, height: 25 };
  const each = Math.max(0.001, Math.round((job.weight / job.packs) * 1000) / 1000);
  body.packages = Array.from({ length: job.packs }, () => ({
    weight: each, length: b.length, width: b.width, height: b.height,
    ...(full ? { description: cut(job.contents, 200) || "Ябълки" } : {}),
  }));
  const services: Record<string, unknown> = {};
  if (job.cod > 0) services.cod_amount = round2(job.cod);
  if (job.payAfterAccept) services.shipment_review = true;
  if (Object.keys(services).length) body.service_codes = services;
  return body;
}
function pigeonQuote(d: any): Quote {
  if (!d || typeof d.total_price !== "number") fail("Pigeon Express не върна цена.");
  const lines: Line[] = [];
  if (Number(d.shipping_price) > 0) lines.push({ text: "Куриерска услуга", price: round2(d.shipping_price) });
  if (Number(d.total_service_fees) > 0) lines.push({ text: "Допълнителни услуги и такси", price: round2(d.total_service_fees) });
  return { price: round2(d.total_price), currency: String(d.currency || "EUR"), lines, expected: null };
}
// „delivered“ се хваща отделно по-долу; „shipment_in_delivery“ (в офиса / при куриера) НЕ е краен статус
// Доставена е само когато клиентът я е взел („shipment_delivered_to_recipient“). „shipment_delivered_to_office“ значи,
// че е стигнала до офиса/автомата и чака — проследяването трябва да продължи.
const pigeonDelivered = (code: unknown) => {
  const s = String(code || "");
  return /delivered/i.test(s) && !/not_delivered|undelivered|office|locker|hub|return|sender/i.test(s);
};
const PIGEON_FINAL = /cancel|redirect|untracked|return|refus|lost|destroy/i;
function pigeonTrack(number: string, t: any): Track {
  const code = String(t.status_code || "");
  const events: Event[] = (t.tracking || []).map((e: any) => ({
    time: iso(e.created_at) || "", text: cut(e.status, 200), place: "",
  })).filter((e: Event) => e.time || e.text);
  const done = (t.tracking || []).slice().reverse().find((e: any) => pigeonDelivered(e.status_code));
  const delivered = pigeonDelivered(code) || !!done;
  return {
    number,
    status: cut(t.status || (events.length ? events[events.length - 1].text : "Регистрирана пратка"), 190),
    statusEn: cut(code, 190),
    final: delivered || PIGEON_FINAL.test(code),
    delivered,
    deliveredAt: delivered ? (iso(done?.created_at) || iso(t.delivery_date)) : null,
    expected: iso(t.expected_delivery_date),
    events,
  };
}

// ============================================================================ общо
export async function account(c: Conn): Promise<Account> {
  if (c.courier === "pigeon") {
    const d = await pigeon(c, "GET", "addresses");
    const list: any[] = d.data || [];
    const main = list.find((x) => x.is_default) || list[0];
    return {
      name: cut(main?.contact_name, 160) || "Клиент на Pigeon Express",
      details: list.length
        ? list.slice(0, 3).map((a) => (a.is_default ? "Адрес по подразбиране: " : "Адрес: ") + cut(a.label, 200))
        : ["В профила няма запазен адрес — изпращането е от офис на Pigeon."],
    };
  }
  if (c.courier === "econt") {
    const d = await econt(c, "Profile/ProfileService.getClientProfiles.json", {});
    const p = (d.profiles || [])[0];
    if (!p) fail("Акаунтът в Еконт няма клиентски профил.");
    const cl = p.client || {};
    const details = [
      cl.clientNumber ? "Клиентски номер: " + cl.clientNumber : "",
      (cl.phones || []).length ? "Телефон: " + cl.phones.join(", ") : "",
      cl.juridicalEntity ? "Юридическо лице" + (cl.molName ? ", МОЛ " + cl.molName : "") : "Физическо лице",
      ...(p.addresses || []).slice(0, 3).map((a: any) => "Адрес: " + [a.city?.name, a.quarter, a.street, a.num, a.other].filter(Boolean).join(" ")),
    ].filter(Boolean);
    return { name: cut(cl.name, 160) || "Клиент на Еконт", details, payouts: econtPayoutList(d.profiles || []) };
  }
  const d = await speedy(c, "client/contract", {});
  const clients: any[] = d.clients || [];
  const sv = await speedy(c, "services", {}).catch(() => ({ services: [] }));
  return {
    name: cut(clients[0]?.clientName, 160) || "Клиент на Спиди",
    details: clients.slice(0, 4).map((x) => [x.objectName, x.address?.fullAddressString].filter(Boolean).join(" — ") || "Обект " + x.clientId),
    services: (sv.services || []).filter((x: any) => x && x.id).map((x: any) => ({ id: Number(x.id), name: cut(x.name || x.nameEn, 80) })),
  };
}

export async function quote(job: Job): Promise<Quote> {
  if (job.courier === "pigeon") {
    const d = await pigeon(job, "POST", "shipments/calculate", await pigeonBody(job, false));
    return pigeonQuote(d.data);
  }
  if (job.courier === "econt") {
    const d = await econt(job, "Shipments/LabelService.createLabel.json", { label: await econtLabel(job), mode: "calculate" });
    return econtQuote(d.label);
  }
  const { id, add } = speedyServices(job);
  const sender = job.sender.kind === "office" && job.sender.office
    ? { clientId: await speedyOwnId(job), dropoffOfficeId: Number(job.sender.office) } : undefined;
  const recipient: Record<string, unknown> = { privatePerson: true };
  if (job.receiver.kind === "office") {
    if (!job.receiver.office) fail("Не е избран офис на Спиди за получателя.");
    recipient.pickupOfficeId = Number(job.receiver.office);
  } else recipient.addressLocation = { countryId: 100, siteId: await speedySite(job, job.receiver) };
  const d = await speedy(job, "calculate", {
    sender, recipient,
    service: { serviceIds: [id], autoAdjustPickupDate: true, additionalServices: Object.keys(add).length ? add : undefined },
    content: { parcelsCount: job.packs, totalWeight: job.weight },
    payment: { courierServicePayer: "RECIPIENT" },
  });
  const r = (d.calculations || [])[0];
  if (!r) fail("Спиди не върна цена.");
  if (r.error) fail(speedyMessage(r.error));
  return speedyQuote(r.price, r.deliveryDeadline);
}

export async function create(job: Job): Promise<Label> {
  if (job.courier === "pigeon") {
    /* отговорът при създаване е без цена — тя се взима предварително от „изчисли“ */
    const q = await quote(job).catch(() => null);
    const body = await pigeonBody(job, true);
    Object.assign(body, {
      receiver_name: cut(job.receiver.name, 255), receiver_phone: phone(job.receiver.phone),
      inventory_items: [{ description: cut(job.contents, 200) || "Ябълки", quantity: 1 }],
      external_reference: cut(job.ref, 100) || undefined,
      note: job.note ? cut(job.note, 500) : undefined,
    });
    if (job.receiver.email) body.receiver_email = cut(job.receiver.email, 255);
    const d = (await pigeon(job, "POST", "shipments", body)).data;
    if (!d?.reference_number) fail("Pigeon Express не върна номер на товарителница.");
    const number = String(d.reference_number);
    const parcels = (d.packages || []).map((p: any) => String(p.tracking_number || "")).filter(Boolean);
    return {
      price: q ? q.price : null, currency: q ? q.currency : "EUR", lines: q ? q.lines : [], expected: null,
      number, parcels: parcels.length ? parcels : [number], pdfUrl: null,
    };
  }
  if (job.courier === "econt") {
    const send = async (j: Job) => {
      const label = await econtLabel(j);
      try {
        return await econt(j, "Shipments/LabelService.createLabel.json", { label, mode: "create" });
      } catch (e) {
        /* без лични данни: само услугите и описът */
        console.error("econt create failed", JSON.stringify({ error: String((e as Error)?.message ?? e), services: label.services, packingListType: label.packingListType, packingList: label.packingList }));
        throw e;
      }
    };
    let d: any;
    try {
      d = await send(job);
    } catch (e) {
      /* профилът не е показал, че споразумението е по департамент → същата заявка, но с опис */
      if (!(e instanceof CourierError) || job.packing || !job.payout || !/опис|департамент/i.test(e.message)) throw e;
      d = await send({ ...job, packing: true });
    }
    const l = d.label;
    if (!l?.shipmentNumber) fail("Еконт не върна номер на товарителница.");
    return { ...econtQuote(l), number: String(l.shipmentNumber), parcels: [String(l.shipmentNumber)], pdfUrl: https(l.pdfURL) };
  }
  const s = job.sender, r = job.receiver;
  const { id, add } = speedyServices(job);
  const sender: Record<string, unknown> = { phone1: { number: phone(s.phone) } };
  if (s.contact) sender.contactName = cut(s.contact, 60);
  if (s.email) sender.email = cut(s.email, 255);
  if (s.kind === "office") {
    if (!s.office) fail("Не е избран офис на Спиди, от който се изпраща (Настройки на куриерите).");
    sender.dropoffOfficeId = Number(s.office);
  }
  const recipient: Record<string, unknown> = { phone1: { number: phone(r.phone) }, clientName: cut(r.name, 60), privatePerson: true };
  if (r.email) recipient.email = cut(r.email, 255);
  if (r.kind === "office") {
    if (!r.office) fail("Не е избран офис на Спиди за получателя.");
    recipient.pickupOfficeId = Number(r.office);
  } else {
    if (!r.address) fail("Липсва адресът на получателя.");
    recipient.address = { countryId: 100, siteId: await speedySite(job, r), addressNote: cut(r.address, 200) };
  }
  const d = await speedy(job, "shipment", {
    sender, recipient,
    service: { serviceId: id, autoAdjustPickupDate: true, additionalServices: Object.keys(add).length ? add : undefined },
    content: { parcelsCount: job.packs, totalWeight: job.weight, contents: cut(job.contents, 100) || "Ябълки", package: "BOX" },
    payment: { courierServicePayer: "RECIPIENT" },
    ref1: cut(job.ref, 30),
    shipmentNote: job.note ? cut(job.note, 200) : undefined,
  });
  if (!d.id) fail("Спиди не върна номер на товарителница.");
  const q = d.price ? speedyQuote(d.price, d.deliveryDeadline) : { price: 0, currency: "EUR", lines: [], expected: iso(d.deliveryDeadline) };
  return { ...q, number: String(d.id), parcels: (d.parcels || []).map((p: any) => String(p.id)), pdfUrl: null };
}

export async function cancel(c: Conn, number: string): Promise<void> {
  if (c.courier === "pigeon") {
    await pigeon(c, "POST", "shipments/" + encodeURIComponent(number) + "/cancel");
    return;
  }
  if (c.courier === "econt") {
    const d = await econt(c, "Shipments/LabelService.deleteLabels.json", { shipmentNumbers: [number] });
    const r = (d.results || [])[0];
    if (r?.error) fail(econtMessage(r.error));
    return;
  }
  await speedy(c, "shipment/cancel", { shipmentId: number, comment: "Анулирана от собственика" });
}

/* Еконт: PDF е по адрес; Спиди и Pigeon: PDF идва като файл */
export async function pdf(c: Conn, number: string, parcels: string[], paper: "A6" | "A4"): Promise<Uint8Array> {
  if (c.courier === "pigeon") {
    const r = await pigeonRaw(c, "GET", "shipments/" + encodeURIComponent(number) + "/label?format=" + (paper === "A4" ? "a4" : "pdf150"));
    if (r.ok && (r.headers.get("content-type") || "").includes("pdf")) return new Uint8Array(await r.arrayBuffer());
    let err: any = null;
    try { err = JSON.parse(await r.text()); } catch (_e) { /* */ }
    return fail(err ? pigeonMessage(err, r.status) : "Pigeon Express не върна етикет.");
  }
  const res = await speedyRaw(c, "print", {
    paperSize: paper,
    parcels: (parcels.length ? parcels : [number]).map((id) => ({ parcel: { id } })),
  });
  const type = res.headers.get("content-type") || "";
  if (type.includes("pdf")) return new Uint8Array(await res.arrayBuffer());
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch (_e) { /* */ }
  return fail(data?.error ? speedyMessage(data.error) : "Спиди не върна етикет.");
}

export async function track(c: Conn, numbers: string[]): Promise<Track[]> {
  const out: Track[] = [];
  if (c.courier === "econt") {
    for (let i = 0; i < numbers.length; i += 100) {
      const d = await econt(c, "Shipments/ShipmentService.getShipmentStatuses.json", { shipmentNumbers: numbers.slice(i, i + 100) });
      for (const r of d.shipmentStatuses || []) {
        if (r.status) out.push(econtTrack(r.status));
        else if (r.error) out.push({ number: "", status: "", statusEn: "", final: false, delivered: false, deliveredAt: null, expected: null, events: [], error: econtMessage(r.error) });
      }
    }
    return out;
  }
  if (c.courier === "pigeon") {
    for (let i = 0; i < numbers.length; i += 100) {
      const part = numbers.slice(i, i + 100);
      const d = await pigeon(c, "POST", "shipments/track/bulk", { references: part });
      for (const n of part) {
        const t = d.data?.[n];
        if (!t) continue;
        if (t.found === false) {
          out.push({ number: n, status: "", statusEn: "", final: false, delivered: false, deliveredAt: null, expected: null, events: [], error: cut(t.error, 200) || "Пратката не е намерена." });
        } else out.push(pigeonTrack(n, t));
      }
    }
    return out;
  }
  for (let i = 0; i < numbers.length; i += 10) {
    const d = await speedy(c, "track", { parcels: numbers.slice(i, i + 10).map((id) => ({ id })) });
    for (const p of d.parcels || []) {
      if (p.error) {
        out.push({ number: String(p.parcelId || ""), status: "", statusEn: "", final: false, delivered: false, deliveredAt: null, expected: null, events: [], error: speedyMessage(p.error) });
        continue;
      }
      const ops: any[] = (p.operations || []).slice().sort((a, b) => String(a.dateTime).localeCompare(String(b.dateTime)));
      const events: Event[] = ops.map((o) => ({
        time: iso(o.dateTime) || "",
        text: cut([o.description, o.comment].filter(Boolean).join(" — "), 200),
        place: cut(o.place, 160),
      }));
      const last = ops[ops.length - 1];
      const done = ops.find((o) => o.operationCode === -14);
      out.push({
        number: String(p.parcelId),
        status: last ? cut(last.description, 190) : "Създадена",
        statusEn: last ? String(last.operationCode) : "",
        final: last ? SPEEDY_FINAL.has(Number(last.operationCode)) : false,
        delivered: !!done,
        deliveredAt: done ? iso(done.dateTime) : null,
        expected: null,
        events,
      });
    }
  }
  return out;
}

export const trackingUrl = (courier: string, number: string) =>
  courier === "econt" ? "https://www.econt.com/services/track-shipment/" + encodeURIComponent(number)
  : courier === "speedy" ? "https://www.speedy.bg/bg/track-shipment?shipmentNumber=" + encodeURIComponent(number)
  : "https://track.pigeonexpress.com/?tracking_number=" + encodeURIComponent(number);
