// Писмо: потвърждение за получен отказ от договор. Ползва се от withdrawal-email (изпращане) и emails (преглед в панела).
import { button, colors as K, esc, fonts as F, h1, h2, kicker, layout, link, p, panel, PHONE, PHONE_TEL, SITE, small, steps, textFooter } from "./mail.ts";

const when = (iso: string) =>
  new Intl.DateTimeFormat("bg-BG", { timeZone: "Europe/Sofia", dateStyle: "long", timeStyle: "short" }).format(new Date(iso));


type Row = Record<string, any>;
const WHY = "Получавате това писмо, защото подадохте отказ от договор на umarevska-yabalka.com. Запазете го — то е потвърждение, че отказът е получен.";

export function renderWithdrawal(m: Row) {
  const at = when(m.created_at);
  const body = kicker("Отказ от договор")
    + h1("Получихме вашия отказ от договора")
    + p(`Това писмо потвърждава, че заявлението ви за отказ от договора е получено на <strong style="color:${K.ink}">${esc(at)}</strong>.`)
    + `<p style="margin:0 0 8px;font-family:${F.SANS};font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${K.muted}">Съдържание на заявлението</p>`
    + panel(`<div style="white-space:pre-line">${esc(m.message)}</div>`)
    + h2("Какво следва")
    + steps([
      "Свързваме се с вас, за да уговорим връщането на стоката.",
      "Връщате стоката до 14 дни от отказа. Разходите за връщането са за ваша сметка.",
      "Възстановяваме платената сума, включително стандартната доставка до вас, до 14 дни от получаването на отказа. Можем да задържим плащането, докато получим стоката обратно.",
    ])
    + small("Правото на отказ не се прилага за пресните ябълки и за разпечатани сок и оцет. Подробностите са в " + link(SITE + "/obshti-usloviya.html#otkaz", "Общите условия") + ".")
    + p("Въпроси? Обадете се — ще помогнем.", "margin-top:10px")
    + button("tel:" + PHONE_TEL, "Обадете се: " + PHONE, "light");
  const html = layout({ title: "Получихме вашия отказ от договора", preheader: "Потвърждение: отказът ви е получен на " + at + ".", body, why: WHY });
  const text = [
    "Получихме вашия отказ от договора.",
    "Заявлението е получено на " + at + ".", "",
    "Съдържание на заявлението:", String(m.message ?? ""), "",
    "Какво следва:",
    "1. Свързваме се с вас, за да уговорим връщането на стоката.",
    "2. Връщате стоката до 14 дни от отказа. Разходите за връщането са за ваша сметка.",
    "3. Възстановяваме платената сума, включително стандартната доставка до вас, до 14 дни от получаването на отказа. Можем да задържим плащането, докато получим стоката обратно.", "",
    "Правото на отказ не се прилага за пресните ябълки и за разпечатани сок и оцет.",
    "Общи условия: " + SITE + "/obshti-usloviya.html#otkaz",
    "Телефон: " + PHONE,
  ].join("\n") + textFooter(WHY);
  return { subject: "Получихме вашия отказ от договора", html, text };
}
