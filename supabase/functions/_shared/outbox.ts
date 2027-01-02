// Изпращане на писмата до клиентите — общо за order-email, withdrawal-email, reviews и emails.
//   • mailSettings / mailOn — кое писмо е включено (таблица email_settings, управлява се от панела → „Имейли“);
//   • deliver — праща през Resend и записва писмото в дневника email_log;
//   • optouts — адресите, които не искат покани за отзив и писма с отстъпки.
const API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("MAIL_FROM") || "Умаревска Ябълка <porachki@umarevska-yabalka.com>";
const REPLY_TO = Deno.env.get("MAIL_REPLY_TO") || "";

const KINDS = ["order", "shipped", "withdrawal", "invite", "voucher", "thanks", "reminder", "holiday", "stock"] as const;
export type Kind = typeof KINDS[number];
const MARKETING: Kind[] = ["thanks", "reminder", "holiday"];   // без запис в базата се смятат за спрени
type Setting = { enabled: boolean; options: Record<string, any> };

export const okEmail = (e: unknown) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(String(e ?? ""));

/* при грешка в базата спира с грешка, вместо да гадае: спряно писмо не бива да тръгне */
export async function mailSettings(sb: any): Promise<Record<Kind, Setting>> {
  const { data, error } = await sb.from("email_settings").select("kind, enabled, options");
  if (error) throw new Error("email_settings: " + error.message);
  const out = {} as Record<Kind, Setting>;
  for (const k of KINDS) {
    const r = (data ?? []).find((x: any) => x.kind === k);
    out[k] = { enabled: r ? r.enabled === true : !MARKETING.includes(k), options: r?.options ?? {} };
  }
  return out;
}
export const mailOn = async (sb: any, kind: Kind) => (await mailSettings(sb))[kind].enabled;

export async function optouts(sb: any): Promise<Set<string>> {
  const { data, error } = await sb.from("email_optouts").select("email").limit(10000);
  if (error) throw new Error("email_optouts: " + error.message);
  return new Set((data ?? []).map((r: any) => r.email));
}
export const normEmail = (e: unknown) => String(e ?? "").trim().toLowerCase();

type Mail = {
  kind: Kind; to: string; subject: string; html: string; text: string;
  key: string;                            // Idempotency-Key: едно и също писмо не тръгва два пъти при повторен опит
  id?: string;                            // номер на записа в дневника, ако писмото го съдържа (линкът за отписване)
  name?: string | null; order_id?: string; message_id?: string; code_id?: string;
  shipment_id?: string;                   // коя пратка: едно писмо за товарителница (пази го индекс в базата)
  alert_id?: string;                      // кое записване за изчерпан продукт: едно писмо (пази го индекс в базата)
  campaign?: string;                      // кой празник: едно писмо на адрес за всеки (пази го индекс в базата)
  headers?: Record<string, string>;
};
export async function deliver(sb: any, m: Mail): Promise<boolean> {
  const id = m.id ?? crypto.randomUUID();
  const { error: logErr } = await sb.from("email_log").insert({
    id, kind: m.kind, email: m.to, name: m.name ?? null, subject: m.subject,
    order_id: m.order_id ?? null, message_id: m.message_id ?? null, code_id: m.code_id ?? null, ...(m.campaign ? { campaign: m.campaign } : {}),
    ...(m.shipment_id ? { shipment_id: m.shipment_id } : {}), ...(m.alert_id ? { alert_id: m.alert_id } : {}),
  });
  if (logErr) {
    console.error("email_log:", logErr.message);
    if (m.id) return false;               // без запис линкът за отписване няма да работи
  }
  let ok = false, resendId: string | null = null, error: string | null = null;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": "Bearer " + API_KEY, "Content-Type": "application/json", "Idempotency-Key": m.key },
      body: JSON.stringify({
        from: FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text,
        ...(REPLY_TO ? { reply_to: REPLY_TO } : {}), ...(m.headers ? { headers: m.headers } : {}),
      }),
    });
    const j = await res.json().catch(() => ({}));
    ok = res.ok;
    if (ok) resendId = j.id ?? null;
    else error = String(j.message || j.name || "HTTP " + res.status).slice(0, 400);
  } catch (e) {
    error = String((e as Error)?.message ?? e).slice(0, 400);
  }
  if (!logErr) await sb.from("email_log").update({ status: ok ? "sent" : "failed", resend_id: resendId, error }).eq("id", id);
  return ok;
}
