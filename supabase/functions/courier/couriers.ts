// Връзка с куриерите — Еконт и Спиди. Само заявките към тях; базата и правата са в index.ts.
//
// Еконт:  https://ee.econt.com/services/  — JSON: POST {адрес}/{Услуга.метод}.json, Basic auth с акаунта от e-Econt.
//         Тестова система: https://demo.econt.com/ee/services/ (товарителниците там не са истински).
// Спиди:  https://api.speedy.bg/v1/       — JSON: POST {адрес}/{метод}, потребител и парола в тялото на всяка заявка.
//
// Пише се само с типове, които Node може да прескочи (--experimental-strip-types), за да се тества и локално.

export type Courier = "econt" | "speedy";
export type Creds = { user: string; pass: string };
export type Conn = { courier: Courier; creds: Creds; demo?: boolean };
export type Party = { name: string; phone: string; email?: string; contact?: string };
export type Place = { kind: "office" | "address"; office?: string; city?: string; postCode?: string; address?: string };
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
};
export type Line = { text: string; price: number };
export type Quote = { price: number; currency: string; lines: Line[]; expected: string | null };
export type Label = Quote & { number: string; parcels: string[]; pdfUrl: string | null };
export type Event = { time: string; text: string; place: string };
export type Track = {
  number: string; status: string; statusEn: string; final: boolean; delivered: boolean;
  deliveredAt: string | null; expected: string | null; events: Event[]; error?: string;
};
export type Account = { name: string; details: string[]; services?: { id: number; name: string }[] };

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
    shipmentDescription: cut(job.contents, 100) || "Ябълки",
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
  if (job.cod > 0) Object.assign(services, { cdAmount: round2(job.cod), cdType: "get", cdCurrency: "EUR" });
  if (Object.keys(services).length) label.services = services;
  if (job.payAfterAccept) label.payAfterAccept = true;
  return label;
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

// ============================================================================ общо
export async function account(c: Conn): Promise<Account> {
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
    return { name: cut(cl.name, 160) || "Клиент на Еконт", details };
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
  if (job.courier === "econt") {
    const d = await econt(job, "Shipments/LabelService.createLabel.json", { label: await econtLabel(job), mode: "create" });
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
  if (c.courier === "econt") {
    const d = await econt(c, "Shipments/LabelService.deleteLabels.json", { shipmentNumbers: [number] });
    const r = (d.results || [])[0];
    if (r?.error) fail(econtMessage(r.error));
    return;
  }
  await speedy(c, "shipment/cancel", { shipmentId: number, comment: "Анулирана от собственика" });
}

/* Еконт: PDF е по адрес; Спиди: PDF идва като файл */
export async function pdf(c: Conn, number: string, parcels: string[], paper: "A6" | "A4"): Promise<Uint8Array> {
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
  : "https://track.pigeonexpress.com/";
