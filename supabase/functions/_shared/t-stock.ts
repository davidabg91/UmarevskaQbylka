// Писмо „Отново в наличност“: до клиент, който е поискал да му пишем, когато изчерпан продукт се върне в магазина.
// Праща се от emails (действие stock) веднъж за записване; оттам идва и прегледът в панела.
import { nameOf } from "./t-reviews.ts";
import { button, colors as K, esc, fonts as F, h1, kicker, layout, p, PHONE, PHONE_TEL, small, textFooter } from "./mail.ts";

const WHY = "Получавате това писмо, защото поискахте да ви уведомим на umarevska-yabalka.com.";
const ONCE = "Това е еднократно писмо. Няма да ви пишем повече за този продукт, освен ако не се запишете отново.";

export function renderStock(x: { name: string; category?: string | null }, img: string, url: string) {
  const name = nameOf(x);
  const body = kicker("Отново в наличност")
    + h1("Продуктът, който чакахте, е тук")
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr>
      <td align="center" bgcolor="${K.soft}" style="background:${K.soft};border:1px solid ${K.line};border-radius:14px;padding:18px">
        <a href="${esc(url)}"><img src="${esc(img)}" width="260" alt="${esc(name)}" style="display:block;width:260px;max-width:100%;height:auto;border-radius:10px;border:0;margin:0 auto"></a>
        <p style="margin:14px 0 0;font-family:${F.SERIF};font-size:22px;font-weight:bold;color:${K.deep}">${esc(name)}</p>
      </td></tr></table>`
    + p(`Поискахте да ви пишем, когато „${esc(name)}“ може пак да се поръча. Вече може.`)
    + button(url, "Поръчайте сега")
    + p("Предпочитате по телефона? Обадете се и ще приемем поръчката ви.", "margin-top:18px")
    + button("tel:" + PHONE_TEL, "Обадете се: " + PHONE, "light")
    + small(ONCE);
  const html = layout({ title: name + " е отново в наличност", preheader: "Вече може да се поръча от сайта.", body, why: WHY });
  const text = [
    "Продуктът, който чакахте, е тук", "",
    `Поискахте да ви пишем, когато „${name}“ може пак да се поръча. Вече може.`, "",
    "Поръчайте сега: " + url, "По телефона: " + PHONE, "", ONCE,
  ].join("\n") + textFooter(WHY);
  return { subject: "Отново в наличност: " + name, html, text };
}
