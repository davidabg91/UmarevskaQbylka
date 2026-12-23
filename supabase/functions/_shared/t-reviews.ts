// Писма: покана за отзив и ваучер за оставен отзив. Ползват се от reviews (изпращане) и emails (преглед в панела).
import { colors as K, esc as escH, fonts as F, h1, h2, kicker, layout, p as para, panel, small, stars, steps, textFooter, voucher } from "./mail.ts";

const SITE = "https://umarevska-yabalka.com/";
const OPT_OUT = Deno.env.get("MAIL_OPT_OUT") || "kaloyan2992@gmail.com";   // същият адрес като в Политиката за поверителност

export const nameOf = (p: any) => (p.category === "variety" ? "Ябълки " + p.name : p.name);
/* снимката на продукта за имейла — JPEG копието в сайта (img/p/), както и за споделяне */
const MIRROR = /\/storage\/v1\/object\/public\/[\w-]+\/([\w.-]+)\.(?:jpe?g|png|webp)$/i;
export function imgOf(p: any) {
  const m = MIRROR.exec(p.image_url || "");
  if (m) return SITE + "img/p/" + m[1] + ".jpg";
  return /^https?:/i.test(p.image_url || "") ? p.image_url : SITE + "img/apples.jpg";
}

/* общо за писмата с ваучер: линк, който прилага кода сам, как се ползва кодът и условията */
export const shopLink = (code: string) => SITE + "?kod=" + encodeURIComponent(code) + "#shop";
export const codeSteps = [
  "Натиснете „Пазарувайте с отстъпката“ — кодът се запазва и ще се приложи сам. Или отворете <a href=\"" + SITE + "\" style=\"color:" + K.green + ";font-weight:bold\">umarevska-yabalka.com</a> и добавете продукти в кошницата.",
  "Във формата за поръчка натиснете „Имате код за отстъпка?“, въведете кода и натиснете „Приложи“.",
  "Отстъпката се приспада веднага от цената на продуктите — виждате новата сума преди да поръчате.",
];
export const codePanel = panel(`<strong style="color:${K.ink}">Условия:</strong> кодът важи за една поръчка, отстъпката е от цената на продуктите (без доставката) и не се комбинира с друг код.`);

export function renderVoucher(o: any, vc: { code: string; percent: number }) {
  const first = String(o.customer_name ?? "").trim().split(/\s+/)[0] || "";
  const shop = shopLink(vc.code);
  const WHY = "Получавате това писмо, защото оставихте отзив за поръчка от umarevska-yabalka.com.";
  const body = kicker("Благодарим за отзива")
    + h1("Благодарим" + (first ? ", " + escH(first) : "") + "!")
    + para("Отзивът ви е получен — ще го публикуваме след кратка проверка. Както обещахме, ето вашия код за <strong>" + vc.percent + "% отстъпка</strong> за следващата поръчка:")
    + voucher(vc.code, vc.percent, shop)
    + h2("Как да използвате кода")
    + steps(codeSteps)
    + codePanel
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
  return { subject: "Вашият код за " + vc.percent + "% отстъпка — благодарим за отзива", html, text };
}

export function renderInvite(o: any, links: { name: string; url: string; img?: string }[], vset: { enabled: boolean; percent: number; mailed?: boolean }) {
  const pc = vset.percent, where = vset.mailed === false ? "на екрана" : "на екрана и по имейл";   // писмото с кода може да е спряно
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
          След като оставите отзив, веднага получавате код за ${pc}% отстъпка за следващата поръчка — ${where}. Важи за всеки отзив, независимо от оценката.</td></tr></table>`) : "")
    + links.map(card).join("")
    + (links.length === 1 ? "" : small("Можете да оцените всеки продукт поотделно."))
    + `<div style="height:6px;line-height:6px;font-size:0">&nbsp;</div>`
    + small(`<strong style="color:${K.green}">✓ Потвърдена покупка.</strong> Линкът е личен — с него отзивът ви се отбелязва като потвърдена покупка, без да въвеждате телефон. Публикуваме всички отзиви, добри и лоши, след кратка проверка.`);
  const html = layout({ title: "Как ви се стори поръчката?", preheader: "Оценете " + links.map((l) => l.name).join(", ") + (vset.enabled ? " и вземете код за " + pc + "% отстъпка" : "") + " — отнема минута.", body, why: WHY });
  const text = [
    "Как ви се стори поръчката" + (first ? ", " + first : "") + "?", "",
    "Надяваме се поръчка " + o.code + " да ви е харесала. Ще се радваме на кратък отзив:", "",
    ...(vset.enabled ? [pc + "% отстъпка за отзива: след като оставите отзив, веднага получавате код за " + pc + "% отстъпка за следващата поръчка (" + where + "). Важи за всеки отзив, независимо от оценката.", ""] : []),
    ...links.map((l) => l.name + ": " + l.url), "",
    "Линкът е личен — с него отзивът се отбелязва като „Потвърдена покупка“.",
  ].join("\n") + textFooter("Получавате това писмо еднократно. Не искате покани за отзив? Пишете ни на " + OPT_OUT + ".");
  return { subject: (vset.enabled ? "Как ви се стори поръчката? Оценете я и вземете " + pc + "% отстъпка" : "Как ви се стори поръчката?") + " (поръчка " + o.code + ")", html, text };
}
