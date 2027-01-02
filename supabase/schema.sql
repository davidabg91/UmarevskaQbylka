-- ============================================================================
--  Умаревска Ябълка — база данни за поръчки, абонаменти, запитвания и статистика
--  Пуска се ВЕДНЪЖ в Supabase → SQL Editor → New query → Run.
--  Може да се пуска и повторно без вреда (нищо не се трие).
--
--  След това добавете администратора с отделна команда (виж края на файла).
-- ============================================================================

-- ---------- кой е администратор ----------
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;   -- без правила: недостъпна през сайта

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- поръчки ----------
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  code          text not null check (char_length(code) <= 16),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  phone         text not null check (char_length(phone) between 5 and 40),
  email         text check (char_length(email) <= 160),
  delivery      text not null default 'address' check (delivery in ('address', 'pickup')),
  address       text check (char_length(address) <= 400),
  pickup_place  text check (char_length(pickup_place) <= 80),
  note          text check (char_length(note) <= 1000),
  items         jsonb not null default '[]'::jsonb check (pg_column_size(items) < 20000),
  total         numeric(10,2) not null default 0 check (total >= 0 and total < 100000),
  status        text not null default 'new' check (status in ('new', 'confirmed', 'shipped', 'done', 'cancelled')),
  admin_note    text check (char_length(admin_note) <= 2000),
  session_id    text check (char_length(session_id) <= 64)
);
create index if not exists orders_created_at_idx on public.orders (created_at desc);

-- ---------- месечни абонаменти ----------
create table if not exists public.subscriptions (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  plan          text not null check (char_length(plan) <= 120),
  price         numeric(10,2) not null default 0 check (price >= 0 and price < 100000),
  kg            numeric(6,1) check (kg >= 0 and kg < 10000),
  customer_name text not null check (char_length(customer_name) between 2 and 120),
  phone         text not null check (char_length(phone) between 5 and 40),
  email         text check (char_length(email) <= 160),
  address       text check (char_length(address) <= 400),
  start_pref    text check (char_length(start_pref) <= 60),
  status        text not null default 'new' check (status in ('new', 'active', 'paused', 'cancelled')),
  delivery_day  smallint check (delivery_day between 1 and 28),   -- на коя дата от месеца се праща
  started_on    date,                                              -- първа доставка
  admin_note    text check (char_length(admin_note) <= 2000),
  session_id    text check (char_length(session_id) <= 64)
);
create index if not exists subscriptions_created_at_idx on public.subscriptions (created_at desc);

-- ---------- отметки „изпратено“ за абонаментните доставки (само за собственика) ----------
create table if not exists public.sub_deliveries (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  subscription_id uuid not null references public.subscriptions (id) on delete cascade,
  due_date        date not null,
  note            text check (char_length(note) <= 500),
  unique (subscription_id, due_date)
);

-- ---------- запитвания от формата за контакт ----------
create table if not exists public.messages (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  phone         text check (char_length(phone) <= 40),
  email         text check (char_length(email) <= 160),
  message       text not null check (char_length(message) between 1 and 3000),
  status        text not null default 'new' check (status in ('new', 'read')),
  session_id    text check (char_length(session_id) <= 64)
);
create index if not exists messages_created_at_idx on public.messages (created_at desc);

-- ---------- анонимна статистика ----------
create table if not exists public.events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id text not null check (char_length(session_id) <= 64),
  visitor_id text check (char_length(visitor_id) <= 64),
  type       text not null check (char_length(type) <= 32),
  name       text check (char_length(name) <= 160),
  path       text check (char_length(path) <= 200),
  device     text check (char_length(device) <= 16),
  referrer   text check (char_length(referrer) <= 120),
  data       jsonb check (pg_column_size(data) < 8000)
);
create index if not exists events_created_at_idx on public.events (created_at);

-- ============================================================================
--  Правила за достъп (Row Level Security)
--  Посетителите могат САМО да добавят нови редове. Четене/промяна — само администраторът.
-- ============================================================================
alter table public.orders         enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.sub_deliveries enable row level security;
alter table public.messages       enable row level security;
alter table public.events         enable row level security;

grant usage on schema public to anon, authenticated;
grant insert on public.orders, public.subscriptions, public.messages, public.events to anon, authenticated;
grant select, update, delete on public.orders, public.subscriptions, public.messages, public.events to authenticated;
grant select, insert, update, delete on public.sub_deliveries to authenticated;

-- посетител: нова поръчка / абонамент / запитване винаги влиза със статус „нова“
drop policy if exists "public insert orders" on public.orders;
create policy "public insert orders" on public.orders
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null);

drop policy if exists "public insert subscriptions" on public.subscriptions;
create policy "public insert subscriptions" on public.subscriptions
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and delivery_day is null and started_on is null);

drop policy if exists "public insert messages" on public.messages;
create policy "public insert messages" on public.messages
  for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists "public insert events" on public.events;
create policy "public insert events" on public.events
  for insert to anon, authenticated
  with check (true);

-- администратор: пълен достъп
drop policy if exists "admin select orders" on public.orders;
create policy "admin select orders" on public.orders for select to authenticated using (public.is_admin());
drop policy if exists "admin update orders" on public.orders;
create policy "admin update orders" on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete orders" on public.orders;
create policy "admin delete orders" on public.orders for delete to authenticated using (public.is_admin());

drop policy if exists "admin select subscriptions" on public.subscriptions;
create policy "admin select subscriptions" on public.subscriptions for select to authenticated using (public.is_admin());
drop policy if exists "admin update subscriptions" on public.subscriptions;
create policy "admin update subscriptions" on public.subscriptions for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete subscriptions" on public.subscriptions;
create policy "admin delete subscriptions" on public.subscriptions for delete to authenticated using (public.is_admin());

drop policy if exists "admin all sub_deliveries" on public.sub_deliveries;
create policy "admin all sub_deliveries" on public.sub_deliveries for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin select messages" on public.messages;
create policy "admin select messages" on public.messages for select to authenticated using (public.is_admin());
drop policy if exists "admin update messages" on public.messages;
create policy "admin update messages" on public.messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete messages" on public.messages;
create policy "admin delete messages" on public.messages for delete to authenticated using (public.is_admin());

drop policy if exists "admin select events" on public.events;
create policy "admin select events" on public.events for select to authenticated using (public.is_admin());
drop policy if exists "admin delete events" on public.events;
create policy "admin delete events" on public.events for delete to authenticated using (public.is_admin());

-- ============================================================================
--  Известия на телефона на собственика (Web Push)
--  При нов ред базата вика функцията supabase/functions/notify, която праща известието.
-- ============================================================================
create extension if not exists pg_net;

alter table public.orders        add column if not exists notified_at timestamptz;
alter table public.subscriptions add column if not exists notified_at timestamptz;
-- избран сорт и бележка от клиента към абонамента
alter table public.subscriptions
  add column if not exists variety text check (char_length(variety) <= 120),
  add column if not exists note text check (char_length(note) <= 1000);
alter table public.messages      add column if not exists notified_at timestamptz;

-- посетител не може сам да отбележи реда си като „вече известен“
drop policy if exists "public insert orders" on public.orders;
create policy "public insert orders" on public.orders
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and notified_at is null);
drop policy if exists "public insert subscriptions" on public.subscriptions;
create policy "public insert subscriptions" on public.subscriptions
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and delivery_day is null and started_on is null and notified_at is null);
drop policy if exists "public insert messages" on public.messages;
create policy "public insert messages" on public.messages
  for insert to anon, authenticated
  with check (status = 'new' and notified_at is null);

-- устройствата, на които собственикът е включил известията
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  endpoint   text not null unique check (char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300)
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;
drop policy if exists "admin all push_subscriptions" on public.push_subscriptions;
create policy "admin all push_subscriptions" on public.push_subscriptions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- вътрешни стойности (ключът за подписване на известията); достъпни само за функцията
create table if not exists public.app_private (
  key   text primary key,
  value text not null
);
alter table public.app_private enable row level security;
revoke all on public.app_private from anon, authenticated;

-- ВНИМАНИЕ: адресът по-долу е на конкретния проект; при друг проект го сменете.
create or replace function public.um_notify_new()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    perform net.http_post(
      url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/notify',
      body := '{}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
  exception when others then
    null;  -- поръчка никога не бива да се провали заради известие
  end;
  return new;
end;
$$;
revoke all on function public.um_notify_new() from public, anon, authenticated;

drop trigger if exists um_notify_orders on public.orders;
create trigger um_notify_orders after insert on public.orders for each row execute function public.um_notify_new();
drop trigger if exists um_notify_subscriptions on public.subscriptions;
create trigger um_notify_subscriptions after insert on public.subscriptions for each row execute function public.um_notify_new();
drop trigger if exists um_notify_messages on public.messages;
create trigger um_notify_messages after insert on public.messages for each row execute function public.um_notify_new();

-- ============================================================================
--  Куриер, офис, тегло и цена на доставката към поръчката
-- ============================================================================
alter table public.orders
  add column if not exists courier        text check (courier in ('econt', 'speedy', 'pigeon')),
  add column if not exists city           text check (char_length(city) <= 120),
  add column if not exists office_code    text check (char_length(office_code) <= 20),
  add column if not exists office_name    text check (char_length(office_name) <= 300),
  add column if not exists delivery_price numeric(8,2) check (delivery_price >= 0 and delivery_price < 10000),
  add column if not exists weight_kg      numeric(7,2) check (weight_kg >= 0 and weight_kg < 100000);
alter table public.orders drop constraint if exists orders_delivery_check;
alter table public.orders add constraint orders_delivery_check check (delivery in ('office', 'address', 'pickup'));

-- ============================================================================
--  Каталог: продукти, абонаментни планове, настройки (промо лента) и снимки
--  Редактират се от админ панела; сайтът ги чете с публичния ключ.
-- ============================================================================
create table if not exists public.products (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  sort          integer not null default 0,
  active        boolean not null default true,
  name          text not null check (char_length(name) between 1 and 120),
  description   text check (char_length(description) <= 600),
  tag           text check (char_length(tag) <= 80),
  color         text not null default '#c1272d' check (color ~ '^#[0-9a-fA-F]{6}$'),
  image_url     text check (char_length(image_url) <= 600),
  category      text not null default 'variety' check (category in ('variety', 'mix-juice')),
  sale_type     text not null default 'kg' check (sale_type in ('kg', 'unit')),
  price         numeric(8,2) not null check (price >= 0 and price < 10000),
  weights       jsonb not null default '[5,10,20]'::jsonb,
  unit_label    text not null default 'бр.' check (char_length(unit_label) <= 20),
  unit_kg       numeric(6,2) not null default 1 check (unit_kg >= 0 and unit_kg < 1000),
  featured      boolean not null default false,
  badge         text check (char_length(badge) <= 60),
  lead          text check (char_length(lead) <= 800),
  note          text check (char_length(note) <= 60),
  bullets       jsonb not null default '[]'::jsonb,
  promo_percent numeric(5,2) check (promo_percent >= 0 and promo_percent <= 90),
  promo_label   text check (char_length(promo_label) <= 40),
  promo_until   date
);
create table if not exists public.plans (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  sort        integer not null default 0,
  active      boolean not null default true,
  tier        text not null check (char_length(tier) between 1 and 40),
  title       text not null check (char_length(title) between 1 and 80),
  kg          numeric(6,1) not null default 0 check (kg >= 0 and kg < 10000),
  price       numeric(8,2) not null check (price >= 0 and price < 10000),
  description text check (char_length(description) <= 400),
  perks       jsonb not null default '[]'::jsonb,
  save_note   text check (char_length(save_note) <= 120),
  badge       text check (char_length(badge) <= 40),
  hot         boolean not null default false,
  image_url   text check (char_length(image_url) <= 600)
);
create table if not exists public.site_settings (
  key   text primary key check (char_length(key) <= 60),
  value jsonb not null
);
-- размери на плода за продуктите на килограм: [{"name":"Едър","range":"8,5+ см","price":2}, …]
-- първият е избран по подразбиране и цената му е равна на products.price
alter table public.products add column if not exists sizes jsonb not null default '[]'::jsonb;
alter table public.products drop constraint if exists products_sizes_check;
alter table public.products add constraint products_sizes_check check (jsonb_typeof(sizes) = 'array' and jsonb_array_length(sizes) <= 6);
-- задължителна информация за храните, която се показва преди поръчката:
-- произход, клас на качество и сортове в микса (ябълки); нетно количество в литри (от него се смята цената за литър),
-- условия на съхранение и хранителна стойност [{"label":"Въглехидрати","value":"11 g"}, …] (сок, оцет)
alter table public.products add column if not exists origin        text check (char_length(origin) <= 60);
alter table public.products add column if not exists quality_class text check (char_length(quality_class) <= 30);
alter table public.products add column if not exists varieties     text check (char_length(varieties) <= 200);
alter table public.products add column if not exists volume_l      numeric(7,3) check (volume_l > 0 and volume_l < 1000);
alter table public.products add column if not exists storage       text check (char_length(storage) <= 600);
alter table public.products add column if not exists nutrition     jsonb not null default '[]'::jsonb;
alter table public.products drop constraint if exists products_nutrition_check;
alter table public.products add constraint products_nutrition_check check (jsonb_typeof(nutrition) = 'array' and jsonb_array_length(nutrition) <= 14);
alter table public.products      enable row level security;
alter table public.plans         enable row level security;
alter table public.site_settings enable row level security;
grant select on public.products, public.plans, public.site_settings to anon, authenticated;
grant insert, update, delete on public.products, public.plans, public.site_settings to authenticated;

drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products for select to anon, authenticated using (active);
drop policy if exists "admin write products" on public.products;
create policy "admin write products" on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "public read plans" on public.plans;
create policy "public read plans" on public.plans for select to anon, authenticated using (active);
drop policy if exists "admin write plans" on public.plans;
create policy "admin write plans" on public.plans for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "public read settings" on public.site_settings;
create policy "public read settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "admin write settings" on public.site_settings;
create policy "admin write settings" on public.site_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- снимки на продуктите: публично четене през адреса на файла, качване само от администратора
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "admin read product images" on storage.objects;
create policy "admin read product images" on storage.objects for select to authenticated using (bucket_id = 'products' and public.is_admin());
drop policy if exists "admin upload product images" on storage.objects;
create policy "admin upload product images" on storage.objects for insert to authenticated with check (bucket_id = 'products' and public.is_admin());
drop policy if exists "admin update product images" on storage.objects;
create policy "admin update product images" on storage.objects for update to authenticated using (bucket_id = 'products' and public.is_admin()) with check (bucket_id = 'products' and public.is_admin());
drop policy if exists "admin delete product images" on storage.objects;
create policy "admin delete product images" on storage.objects for delete to authenticated using (bucket_id = 'products' and public.is_admin());

-- офиси и автомати на Спиди и Pigeon Express за менюто във формата за поръчка.
-- Пълни се от функцията courier-sync (supabase/functions/courier-sync), която чете публичните им
-- страници с офиси; посетителите само четат. Офисите на Еконт идват на живо от техния интерфейс.
create table if not exists public.courier_offices (
  courier    text not null check (courier in ('speedy', 'pigeon')),
  code       text not null check (char_length(code) <= 30),
  name       text not null check (char_length(name) <= 200),
  city       text not null check (char_length(city) <= 120),
  address    text check (char_length(address) <= 300),
  kind       text not null default 'office' check (kind in ('office', 'automat')),
  updated_at timestamptz not null default now(),
  primary key (courier, code)
);
create index if not exists courier_offices_city_idx on public.courier_offices (courier, city);
alter table public.courier_offices enable row level security;
grant select on public.courier_offices to anon, authenticated;
drop policy if exists "public read courier offices" on public.courier_offices;
create policy "public read courier offices" on public.courier_offices for select to anon, authenticated using (true);

-- всекидневно обновяване на офисите в 03:40 UTC (адресът е публичен и не носи ключове)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'courier-offices-sync';
select cron.schedule('courier-offices-sync', '40 3 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/courier-sync',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);

-- ============================================================================
--  Администраторът се добавя ОТДЕЛНО (имейлът не стои в този публичен файл):
--     insert into public.admins (email) values ('имейл-на-собственика');
--  Същият имейл трябва да има потребител в Authentication → Users.
-- ============================================================================

-- ============================================================================
--  Имейл за потвърждение на поръчката до клиента
--  При нова поръчка с имейл базата вика supabase/functions/order-email (изпраща през Resend).
-- ============================================================================
alter table public.orders add column if not exists emailed_at timestamptz;

drop policy if exists "public insert orders" on public.orders;
create policy "public insert orders" on public.orders
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and notified_at is null and emailed_at is null);

-- ВНИМАНИЕ: адресът по-долу е на конкретния проект; при друг проект го сменете.
create or replace function public.um_order_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null then return new; end if;
  begin
    perform net.http_post(
      url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/order-email',
      body := '{}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
  exception when others then
    null;  -- поръчка никога не бива да се провали заради имейл
  end;
  return new;
end;
$$;
revoke all on function public.um_order_email() from public, anon, authenticated;

drop trigger if exists um_email_orders on public.orders;
create trigger um_email_orders after insert on public.orders for each row execute function public.um_order_email();

-- ============================================================================
--  Отказ от договор (чл. 52а ЗЗП)
--  Формата на страницата с общите условия записва отказа като запитване с kind = 'withdrawal'.
--  Собственикът получава известие (както за всяко запитване), а клиентът — имейл с потвърждение
--  през supabase/functions/withdrawal-email.
-- ============================================================================
alter table public.messages add column if not exists kind text not null default 'contact';
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('contact', 'withdrawal'));
alter table public.messages add column if not exists emailed_at timestamptz;

drop policy if exists "public insert messages" on public.messages;
create policy "public insert messages" on public.messages
  for insert to anon, authenticated
  with check (status = 'new' and notified_at is null and emailed_at is null);

-- ВНИМАНИЕ: адресът по-долу е на конкретния проект; при друг проект го сменете.
create or replace function public.um_withdrawal_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.kind <> 'withdrawal' or new.email is null then return new; end if;
  begin
    perform net.http_post(
      url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/withdrawal-email',
      body := '{}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 10000
    );
  exception when others then
    null;  -- отказът никога не бива да се провали заради имейл
  end;
  return new;
end;
$$;
revoke all on function public.um_withdrawal_email() from public, anon, authenticated;

drop trigger if exists um_email_withdrawals on public.messages;
create trigger um_email_withdrawals after insert on public.messages for each row execute function public.um_withdrawal_email();

-- ============================================================================
--  Товарителници (Еконт и Спиди) от админ панела
--  Създават се, печатат се, анулират се и се проследяват през функцията supabase/functions/courier,
--  която държи акаунтите за куриерите (в app_private или в тайните на функцията) и пише в таблицата.
--  Собственикът само чете таблицата; всички промени минават през функцията.
-- ============================================================================
create table if not exists public.shipments (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  order_id     uuid references public.orders (id) on delete set null,
  courier      text not null check (courier in ('econt', 'speedy', 'pigeon')),
  env          text not null default 'live' check (env in ('live', 'demo')),   -- demo = тестовата система на Еконт
  manual       boolean not null default false,                                  -- номерът е въведен ръчно
  number       text not null check (char_length(number) <= 40),
  parcels      jsonb not null default '[]'::jsonb,                              -- номерата на колетите (за печат при Спиди)
  receiver     text check (char_length(receiver) <= 400),                       -- накратко: до кой офис / адрес
  cod_amount   numeric(10,2),
  price        numeric(10,2),
  currency     text check (char_length(currency) <= 8),
  weight_kg    numeric(7,2),
  packs        smallint,
  pdf_url      text check (char_length(pdf_url) <= 600),
  status       text check (char_length(status) <= 200),
  status_en    text check (char_length(status_en) <= 200),
  final        boolean not null default false,                                  -- няма да има нови събития
  delivered_at timestamptz,
  expected_at  timestamptz,
  events       jsonb not null default '[]'::jsonb check (pg_column_size(events) < 30000),
  tracked_at   timestamptz,
  cancelled_at timestamptz
);
create index if not exists shipments_order_idx on public.shipments (order_id);
create index if not exists shipments_created_at_idx on public.shipments (created_at desc);
alter table public.shipments enable row level security;
revoke all on public.shipments from anon;
grant select on public.shipments to authenticated;
drop policy if exists "admin select shipments" on public.shipments;
create policy "admin select shipments" on public.shipments for select to authenticated using (public.is_admin());

-- обновяване на статусите на пратките 4 пъти на ден (функцията сама пропуска, ако е обновявала скоро)
select cron.unschedule(jobid) from cron.job where jobname = 'shipments-track';
select cron.schedule('shipments-track', '20 6,10,14,18 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/courier',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"track"}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- кога собственикът е звъннал на клиента, че пратката го чака в офис (напомнянето в „Пратки“ се скрива)
alter table public.orders add column if not exists office_called_at timestamptz;

-- ============================================================================
--  Отзиви за продуктите — само от клиенти с доставена поръчка на продукта
--  Записват се САМО през функцията supabase/functions/reviews (тя проверява телефона или личния линк).
--  Всички виждат само одобрените отзиви и само колоните за показване (без поръчката и статуса).
--  Собственикът одобрява, скрива, изтрива и отговаря от админ панела.
-- ============================================================================
alter table public.orders
  add column if not exists done_at           timestamptz,                -- кога поръчката е станала „Завършена“ (за поканата за отзив)
  add column if not exists review_token      text unique check (char_length(review_token) <= 64),   -- личен линк за отзив
  add column if not exists review_invited_at timestamptz,                -- кога е изпратен имейлът с поканата
  add column if not exists review_shared_at  timestamptz,                -- кога собственикът е копирал съобщението за отзив (за ръчно пращане)
  add column if not exists review_shared_via text check (review_shared_via in ('copy', 'sms', 'viber'));

-- поръчките от сайта не могат да идват с попълнени служебни полета
drop policy if exists "public insert orders" on public.orders;
create policy "public insert orders" on public.orders
  for insert to anon, authenticated
  with check (status = 'new' and admin_note is null and notified_at is null and emailed_at is null
    and done_at is null and review_token is null and review_invited_at is null
    and review_shared_at is null and review_shared_via is null);

create or replace function public.um_order_done_at()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then new.done_at := now(); end if;
  return new;
end $$;
drop trigger if exists um_order_done_at on public.orders;
create trigger um_order_done_at before update of status on public.orders for each row execute function public.um_order_done_at();

create table if not exists public.reviews (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  product_id    uuid not null references public.products (id) on delete cascade,
  order_id      uuid references public.orders (id) on delete set null,
  rating        smallint not null check (rating between 1 and 5),
  body          text not null default '' check (char_length(body) <= 2000),
  author        text not null check (char_length(author) between 1 and 60),
  photo_url     text check (char_length(photo_url) <= 400),
  purchased_on  date,                                                     -- кога е поръчано („Потвърдена покупка · ноември 2026“)
  status        text not null default 'pending' check (status in ('pending', 'approved', 'hidden')),
  reply         text check (char_length(reply) <= 1500),                  -- публичен отговор от стопанството
  reply_at      timestamptz,
  source        text check (source in ('link', 'phone')),
  notified_at   timestamptz,
  unique (order_id, product_id)
);
create index if not exists reviews_product_idx on public.reviews (product_id, created_at desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select (id, created_at, updated_at, product_id, rating, body, author, photo_url, purchased_on, reply, reply_at) on public.reviews to anon;
grant select, update, delete on public.reviews to authenticated;
drop policy if exists "public read approved reviews" on public.reviews;
create policy "public read approved reviews" on public.reviews for select to anon using (status = 'approved');
drop policy if exists "admin select reviews" on public.reviews;
create policy "admin select reviews" on public.reviews for select to authenticated using (status = 'approved' or public.is_admin());
drop policy if exists "admin update reviews" on public.reviews;
create policy "admin update reviews" on public.reviews for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin delete reviews" on public.reviews;
create policy "admin delete reviews" on public.reviews for delete to authenticated using (public.is_admin());

-- опити за проверка по телефон (срещу налучкване); пазят се само хеш на адреса и часът
create table if not exists public.review_attempts (
  id  bigserial primary key,
  at  timestamptz not null default now(),
  ip  text not null
);
create index if not exists review_attempts_at_idx on public.review_attempts (at);
alter table public.review_attempts enable row level security;
revoke all on public.review_attempts from anon, authenticated;

-- снимките към отзивите (качва ги само функцията)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reviews', 'reviews', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- известие на телефона на собственика при нов отзив
drop trigger if exists um_notify_reviews on public.reviews;
create trigger um_notify_reviews after insert on public.reviews for each row execute function public.um_notify_new();

-- покана за отзив по имейл веднъж на ден (2 дни след като поръчката стане „Завършена“; всяка поръчка само веднъж)
select cron.unschedule(jobid) from cron.job where jobname = 'review-invites';
select cron.schedule('review-invites', '0 7 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/reviews',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"invite"}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- ============================================================================
--  Кодове за отстъпка
--  • Собственикът генерира кодове в панела („Кодове за отстъпка“) — с процент, бележка и срок по желание.
--  • За всеки оставен отзив клиентът получава код (функцията reviews го създава и праща). Дали се дава и
--    за колко процента решава собственикът в панела → site_settings 'review_voucher' {enabled, percent}.
--  • Всеки код важи за ЕДНА поръчка. Базата сама проверява кода, смята отстъпката от продуктите
--    и го маркира като използван — браузърът не може да си „измисли“ отстъпка.
-- ============================================================================
create table if not exists public.discount_codes (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  code          text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{3,31}$'),
  percent       int  not null check (percent between 1 and 90),
  source        text not null default 'admin' check (source in ('admin', 'review')),
  note          text check (char_length(note) <= 200),
  order_id      uuid references public.orders (id) on delete set null,     -- за отзив: поръчката, за която е оставен отзивът
  review_id     uuid references public.reviews (id) on delete set null,
  expires_at    timestamptz,
  active        boolean not null default true,
  used_at       timestamptz,
  used_order_id uuid references public.orders (id) on delete set null,
  emailed_at    timestamptz                                               -- кога е пратен по имейл (кодовете за отзив)
);
create unique index if not exists discount_codes_review_order on public.discount_codes (order_id) where source = 'review';
create index if not exists discount_codes_used_order on public.discount_codes (used_order_id);

alter table public.discount_codes enable row level security;
drop policy if exists "admin all discount_codes" on public.discount_codes;
create policy "admin all discount_codes" on public.discount_codes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.discount_codes from anon;

alter table public.orders
  add column if not exists subtotal         numeric(10,2),   -- продуктите преди отстъпката
  add column if not exists discount_code    text check (char_length(discount_code) <= 40),
  add column if not exists discount_percent int,
  add column if not exists discount_amount  numeric(10,2);

-- нормализиране: главни букви, без интервали, кирилица → латиница (О→O, А→A …)
create or replace function public.um_norm_code(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(translate(upper(coalesce(p, '')), 'АВЕКМНОРСТХУ', 'ABEKMHOPCTXY'), '\s+', '', 'g')
$$;

-- проверка от формата за поръчка (връща само дали важи и процента)
create or replace function public.um_check_discount(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.discount_codes;
begin
  select * into c from public.discount_codes where code = public.um_norm_code(p_code);
  if not found or not c.active then return jsonb_build_object('ok', false, 'reason', 'invalid'); end if;
  if c.used_at is not null then return jsonb_build_object('ok', false, 'reason', 'used'); end if;
  if c.expires_at is not null and c.expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  return jsonb_build_object('ok', true, 'code', c.code, 'percent', c.percent);
end $$;
revoke all on function public.um_check_discount(text) from public;
grant execute on function public.um_check_discount(text) to anon, authenticated;

-- при нова поръчка: сумата се смята в базата, кодът се проверява и заключва
create or replace function public.um_order_discount()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.discount_codes; sub numeric;
begin
  select coalesce(sum(coalesce((i->>'qty')::numeric, 0) * coalesce((i->>'price')::numeric, 0)), 0) into sub
    from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) i;
  new.subtotal := round(sub, 2);
  new.discount_percent := null; new.discount_amount := null;
  if public.um_norm_code(new.discount_code) = '' then new.discount_code := null; return new; end if;
  select * into c from public.discount_codes where code = public.um_norm_code(new.discount_code) for update;
  if not found or not c.active or c.used_at is not null or (c.expires_at is not null and c.expires_at < now()) then
    raise exception 'UM_DISCOUNT_INVALID' using errcode = 'P0001', hint = 'Кодът за отстъпка не е валиден или вече е използван.';
  end if;
  new.discount_code := c.code;
  new.discount_percent := c.percent;
  new.discount_amount := round(new.subtotal * c.percent / 100.0, 2);
  new.total := new.subtotal - new.discount_amount;
  return new;
end $$;
drop trigger if exists um_order_discount on public.orders;
create trigger um_order_discount before insert on public.orders for each row execute function public.um_order_discount();

-- след записа: кодът става използван (тук поръчката вече съществува)
create or replace function public.um_order_discount_used()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.discount_code is not null then
    update public.discount_codes set used_at = now(), used_order_id = new.id where code = new.discount_code and used_at is null;
  end if;
  return new;
end $$;
drop trigger if exists um_order_discount_used on public.orders;
create trigger um_order_discount_used after insert on public.orders for each row execute function public.um_order_discount_used();

-- настройка по подразбиране за ваучера за отзив (собственикът я сменя от панела)
insert into public.site_settings (key, value) values ('review_voucher', '{"enabled": true, "percent": 5}')
  on conflict (key) do nothing;

-- ============================================================================
--  Уговорена дата за изпращане (коледните кутии) и напомняне преди нея
--  ship_date         — датата, която собственикът въвежда в панела
--  ship_reminded_on  — за кой ден вече е пратено напомняне (попълва го функцията notify)
-- ============================================================================
alter table public.orders
  add column if not exists ship_date date,
  add column if not exists ship_reminded_on date;

-- напомняне на телефона: 08:00 и 18:00 българско време през зимата (06:00 и 16:00 UTC)
select cron.unschedule(jobid) from cron.job where jobname = 'ship-reminders';
select cron.schedule('ship-reminders', '0 6,16 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/notify?due=1',
    body := '{}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000
  );
$job$);

-- ============================================================================
--  Имейли до клиентите: включване и спиране, дневник на изпратените, отписани адреси
--  и благодарствено писмо с ваучер (табът „Имейли“ в панела)
--  Видове: order (потвърждение на поръчка), withdrawal (отказ от договор), invite (покана за отзив),
--          voucher (код за оставен отзив), thanks (благодарност + ваучер, ако клиентът отдавна не е поръчвал).
-- ============================================================================
create table if not exists public.email_settings (
  kind       text primary key check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks')),
  enabled    boolean not null default true,
  options    jsonb not null default '{}',                                  -- thanks: {percent, days}
  updated_at timestamptz not null default now()
);
insert into public.email_settings (kind, enabled, options) values
  ('order', true, '{}'), ('withdrawal', true, '{}'), ('invite', true, '{}'), ('voucher', true, '{}'),
  ('thanks', false, '{"percent": 5, "days": 30}')                          -- пуска го собственикът от панела
  on conflict (kind) do nothing;

-- всяко писмо, което функциите са пратили (или не са успели). Изтрие ли се поръчката, изтриват се и записите за нея.
create table if not exists public.email_log (
  id          uuid primary key default gen_random_uuid(),                  -- ползва се и в линка за отписване
  created_at  timestamptz not null default now(),
  kind        text not null check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks')),
  email       text not null check (char_length(email) <= 320),
  name        text,
  subject     text,
  order_id    uuid references public.orders (id) on delete cascade,
  message_id  uuid references public.messages (id) on delete cascade,
  code_id     uuid references public.discount_codes (id) on delete set null,
  status      text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  error       text check (char_length(error) <= 400),
  resend_id   text,
  restored    boolean not null default false                               -- от преди дневника, възстановено от поръчките
);
create index if not exists email_log_kind_idx  on public.email_log (kind, created_at desc);
create index if not exists email_log_order_idx on public.email_log (order_id);
create index if not exists email_log_email_idx on public.email_log (lower(email));

-- адреси, които не искат покани за отзив и писма с отстъпки (потвържденията за поръчка се пращат и на тях)
create table if not exists public.email_optouts (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  email       text not null unique check (email = lower(btrim(email)) and char_length(email) between 5 and 320),
  source      text not null default 'admin' check (source in ('link', 'admin'))
);

alter table public.email_settings enable row level security;
alter table public.email_log      enable row level security;
alter table public.email_optouts  enable row level security;
revoke all on public.email_settings, public.email_log, public.email_optouts from anon, authenticated;
grant select, insert, update on public.email_settings to authenticated;
grant select on public.email_log to authenticated;
grant select, insert, delete on public.email_optouts to authenticated;
drop policy if exists "admin all email_settings" on public.email_settings;
create policy "admin all email_settings" on public.email_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin read email_log" on public.email_log;
create policy "admin read email_log" on public.email_log for select to authenticated using (public.is_admin());
drop policy if exists "admin all email_optouts" on public.email_optouts;
create policy "admin all email_optouts" on public.email_optouts for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- кодовете от благодарственото писмо
alter table public.discount_codes drop constraint if exists discount_codes_source_check;
alter table public.discount_codes add constraint discount_codes_source_check check (source in ('admin', 'review', 'thanks'));
create unique index if not exists discount_codes_thanks_order on public.discount_codes (order_id) where source = 'thanks';

-- Кой получава благодарственото писмо: одобрен отзив с 5 звезди и p_days дни без нова поръчка.
-- Един клиент = същият телефон ИЛИ същият имейл. Връща и тези, на които срокът още тече (due_at в бъдещето).
-- Не влизат: вече получили такъв ваучер (праща се веднъж на клиент), отписани, с чакаща поръчка, с абонамент,
-- без имейл и такива, при които изпращането е пропаднало 3 пъти.
create or replace function public.um_thanks_candidates(p_days int default 30)
returns table (order_id uuid, order_code text, customer_name text, email text, last_order_at timestamptz, due_at timestamptz, code_id uuid)
language sql stable security definer set search_path = public as $$
  with o as (
    select x.id, x.code, x.created_at, x.status, x.customer_name, nullif(lower(btrim(x.email)), '') as em,
           case when length(x.d) >= 9 then right(x.d, 9) end as ph
    from (select *, regexp_replace(coalesce(phone, ''), '\D', '', 'g') as d from public.orders) x
    where x.status <> 'cancelled'
  ),
  fans as (select distinct o.id, o.em, o.ph from public.reviews r join o on o.id = r.order_id where r.rating = 5 and r.status = 'approved'),
  mine as (select f.id as fan, o.* from fans f join o on o.ph = f.ph or o.em = f.em),
  latest as (select distinct on (fan) fan, id, code, created_at from mine order by fan, created_at desc),
  contact as (select distinct on (fan) fan, customer_name, em from mine where em is not null order by fan, created_at desc),
  people as (
    select distinct on (c.em) c.fan, l.id, l.code, c.customer_name, c.em, l.created_at
    from latest l join contact c on c.fan = l.fan order by c.em, l.created_at desc
  )
  select p.id, p.code, p.customer_name, p.em, p.created_at, p.created_at + make_interval(days => p_days),
         (select d.id from public.discount_codes d join mine m on m.id = d.order_id
           where m.fan = p.fan and d.source = 'thanks' and d.emailed_at is null order by d.created_at desc limit 1)
  from people p
  where not exists (select 1 from mine m where m.fan = p.fan and m.status in ('new', 'confirmed'))
    and not exists (select 1 from public.email_optouts u join mine m on m.em = u.email where m.fan = p.fan)
    and not exists (select 1 from public.discount_codes d join mine m on m.id = d.order_id
                     where m.fan = p.fan and d.source = 'thanks' and (d.emailed_at is not null or d.used_at is not null or not d.active))
    and not exists (select 1 from public.email_log e join mine m on lower(e.email) = m.em
                     where m.fan = p.fan and e.kind = 'thanks' and e.status = 'sent')
    and (select count(*) from public.email_log e where lower(e.email) = p.em and e.kind = 'thanks' and e.status = 'failed') < 3
    and not exists (select 1 from public.subscriptions s join mine m
                      on lower(btrim(s.email)) = m.em or right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 9) = m.ph
                     where m.fan = p.fan and s.status in ('new', 'active'))
  order by p.created_at
$$;
revoke all on function public.um_thanks_candidates(int) from public, anon, authenticated;
grant execute on function public.um_thanks_candidates(int) to service_role;

-- веднъж на ден (09:30 българско време през зимата); ако писмото е спряно в панела, функцията не прави нищо
select cron.unschedule(jobid) from cron.job where jobname = 'thanks-vouchers';
select cron.schedule('thanks-vouchers', '30 7 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/emails',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"thanks"}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- ============================================================================
--  Писмо „Подсещане“ (reminder): маркетинг имейл до всеки, който p_days дни не е поръчвал, със или без отзив.
--  Собственикът редактира в панела темата, заглавието, текста, бутона, дните и отстъпката (0 = без код):
--  email_settings.options {days, percent, subject, title, text, button, products}. Липсващ текст = този от шаблона.
-- ============================================================================
alter table public.email_settings drop constraint if exists email_settings_kind_check;
alter table public.email_settings add constraint email_settings_kind_check check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder'));
alter table public.email_settings drop constraint if exists email_settings_options_check;
alter table public.email_settings add constraint email_settings_options_check check (jsonb_typeof(options) = 'object' and char_length(options::text) <= 8000);
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder'));
alter table public.discount_codes drop constraint if exists discount_codes_source_check;
alter table public.discount_codes add constraint discount_codes_source_check check (source in ('admin', 'review', 'thanks', 'reminder'));
insert into public.email_settings (kind, enabled, options) values ('reminder', false, '{"percent": 0, "days": 50}') on conflict (kind) do nothing;
create unique index if not exists discount_codes_reminder_order on public.discount_codes (order_id) where source = 'reminder';
-- едно подсещане след всяка последна поръчка: записът в дневника е и ключалка срещу двойно пращане
create unique index if not exists email_log_reminder_once on public.email_log (order_id) where kind = 'reminder' and status in ('sending', 'sent');

-- Кой получава подсещането. Един клиент = същият телефон ИЛИ същият имейл; връща и тези, на които срокът още тече.
-- Не влизат: вече подсетени след тази поръчка, отписани, с чакаща поръчка, с абонамент, с последна поръчка преди
-- повече от p_days + 180 дни. Ако клиентът е получил благодарственото писмо, подсещането идва най-рано 30 дни след него, а след празничното — 14 дни.
create or replace function public.um_reminder_candidates(p_days int default 50)
returns table (order_id uuid, order_code text, customer_name text, email text, last_order_at timestamptz, due_at timestamptz)
language sql stable security definer set search_path = public as $$
  with o as (
    select x.id, x.code, x.created_at, x.status, x.customer_name, nullif(lower(btrim(x.email)), '') as em,
           case when length(x.d) >= 9 then right(x.d, 9) end as ph
    from (select *, regexp_replace(coalesce(phone, ''), '\D', '', 'g') as d from public.orders) x
    where x.status <> 'cancelled'
  ),
  mine as (select distinct k.em as who, o.* from (select distinct em, ph from o where em is not null) k join o on o.em = k.em or o.ph = k.ph),
  latest as (select distinct on (who) who, id, code, created_at from mine order by who, created_at desc),
  contact as (select distinct on (em) em, customer_name, created_at from o where em is not null order by em, created_at desc),
  people as (
    select distinct on (l.id) l.id, l.code, c.customer_name, c.em, l.created_at
    from latest l join contact c on c.em = l.who order by l.id, c.created_at desc
  )
  select p.id, p.code, p.customer_name, p.em, p.created_at,
         greatest(p.created_at + make_interval(days => p_days),
                  (select max(e.created_at + case e.kind when 'holiday' then interval '14 days' else interval '30 days' end)
                     from public.email_log e join mine m on lower(e.email) = m.em
                    where m.who = p.em and e.kind in ('thanks', 'holiday') and e.status = 'sent' and e.created_at > p.created_at))
  from people p
  where p.created_at > now() - make_interval(days => p_days + 180)
    and not exists (select 1 from mine m where m.who = p.em and m.status in ('new', 'confirmed'))
    and not exists (select 1 from public.email_optouts u join mine m on m.em = u.email where m.who = p.em)
    and not exists (select 1 from public.email_log e where e.order_id = p.id and e.kind = 'reminder' and e.status in ('sending', 'sent'))
    and (select count(*) from public.email_log e where e.order_id = p.id and e.kind = 'reminder' and e.status = 'failed') < 3
    and not exists (select 1 from public.subscriptions s join mine m
                      on lower(btrim(s.email)) = m.em or right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 9) = m.ph
                     where m.who = p.em and s.status in ('new', 'active'))
  order by p.created_at
$$;
revoke all on function public.um_reminder_candidates(int) from public, anon, authenticated;
grant execute on function public.um_reminder_candidates(int) to service_role;

-- всяка сутрин, 5 минути след благодарственото писмо; спряно в панела → функцията не прави нищо
select cron.unschedule(jobid) from cron.job where jobname = 'reminder-emails';
select cron.schedule('reminder-emails', '35 7 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/emails',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"reminder"}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- ============================================================================
--  Празнично писмо (holiday): поздрав до всички клиенти с имейл, по желание с код за отстъпка като подарък.
--  email_settings.options {holiday: xmas|newyear|other, date, until, percent, subject, title, text, button, products}.
--  campaign = кой празник (напр. xmas-2026): един адрес получава едно писмо за празник. Тръгва от избраната дата,
--  на части (Resend приема 100 писма на ден за целия акаунт), най-много 3 дни.
-- ============================================================================
alter table public.email_settings drop constraint if exists email_settings_kind_check;
alter table public.email_settings add constraint email_settings_kind_check check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday'));
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('order', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday'));
alter table public.email_log add column if not exists campaign text check (char_length(campaign) <= 40);
alter table public.discount_codes drop constraint if exists discount_codes_source_check;
alter table public.discount_codes add constraint discount_codes_source_check check (source in ('admin', 'review', 'thanks', 'reminder', 'holiday'));
alter table public.discount_codes add column if not exists campaign text check (char_length(campaign) <= 40);
insert into public.email_settings (kind, enabled, options) values ('holiday', false, '{"holiday": "xmas", "percent": 5}') on conflict (kind) do nothing;
create unique index if not exists email_log_holiday_once on public.email_log (campaign, lower(email)) where kind = 'holiday' and status in ('sending', 'sent');
create unique index if not exists discount_codes_holiday_order on public.discount_codes (campaign, order_id) where source = 'holiday';

-- Кой още не е получил поздрава за този празник: всеки с неотказана поръчка от последните 2 години, без отписаните.
-- Един клиент = същият телефон ИЛИ същият имейл; неуспешните опити отиват накрая, след 5 спират.
create or replace function public.um_holiday_candidates(p_campaign text)
returns table (order_id uuid, order_code text, customer_name text, email text, last_order_at timestamptz)
language sql stable security definer set search_path = public as $$
  with o as (
    select x.id, x.code, x.created_at, x.customer_name, nullif(lower(btrim(x.email)), '') as em,
           case when length(x.d) >= 9 then right(x.d, 9) end as ph
    from (select *, regexp_replace(coalesce(phone, ''), '\D', '', 'g') as d from public.orders) x
    where x.status <> 'cancelled' and x.created_at > now() - interval '2 years'
  ),
  mine as (select distinct k.em as who, o.* from (select distinct em, ph from o where em is not null) k join o on o.em = k.em or o.ph = k.ph),
  latest as (select distinct on (who) who, id, code, created_at from mine order by who, created_at desc),
  contact as (select distinct on (em) em, customer_name, created_at from o where em is not null order by em, created_at desc),
  people as (
    select distinct on (l.id) l.id, l.code, c.customer_name, c.em, l.created_at
    from latest l join contact c on c.em = l.who order by l.id, c.created_at desc
  ),
  tries as (
    select p.*, (select count(*) from public.email_log e where e.kind = 'holiday' and e.campaign = p_campaign and e.status = 'failed' and lower(e.email) = p.em) as fails
    from people p
    where not exists (select 1 from public.email_optouts u join mine m on m.em = u.email where m.who = p.em)
      and not exists (select 1 from public.email_log e join mine m on lower(e.email) = m.em
                       where m.who = p.em and e.kind = 'holiday' and e.campaign = p_campaign and e.status in ('sending', 'sent'))
  )
  select id, code, customer_name, em, created_at from tries where fails < 5 order by fails, created_at desc
$$;
revoke all on function public.um_holiday_candidates(text) from public, anon, authenticated;
grant execute on function public.um_holiday_candidates(text) to service_role;

-- на 15 минути през деня; спряно, друга дата или достигнат дневен лимит → функцията не прави нищо
select cron.unschedule(jobid) from cron.job where jobname = 'holiday-emails';
select cron.schedule('holiday-emails', '10,25,40,55 7-17 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/emails',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"holiday"}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);

-- ============================================================================
--  Промяна на продуктите в поръчка от админ панела (клиентът добавя нещо по телефона)
--  items_before — какво е поръчал клиентът първоначално (записва се само при първата промяна)
--  edited_at    — кога собственикът е сменил продуктите за последно
--  Сумата, отстъпката по кода и общото се смятат тук, а не в браузъра.
-- ============================================================================
alter table public.orders
  add column if not exists items_before jsonb,
  add column if not exists edited_at    timestamptz;

create or replace function public.um_order_items_edit()
returns trigger language plpgsql set search_path = public as $$
declare sub numeric;
begin
  new.items_before := old.items_before; new.edited_at := old.edited_at;     -- служебни: попълват се само тук
  if new.items is not distinct from old.items then return new; end if;
  if jsonb_typeof(new.items) is distinct from 'array' or jsonb_array_length(new.items) not between 1 and 60 then
    raise exception 'В поръчката трябва да има поне един продукт.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(new.items) i
              where coalesce(i->>'name', '') = '' or coalesce(i->>'qty', '') !~ '^[1-9][0-9]{0,3}$'
                 or coalesce(i->>'price', '') !~ '^[0-9]{1,5}([.][0-9]{1,4})?$') then
    raise exception 'Невалиден продукт, брой или цена в поръчката.' using errcode = 'P0001';
  end if;
  select sum((i->>'qty')::numeric * (i->>'price')::numeric) into sub from jsonb_array_elements(new.items) i;
  new.subtotal := round(sub, 2);
  if new.discount_percent is not null then new.discount_amount := round(new.subtotal * new.discount_percent / 100.0, 2); end if;
  new.total := new.subtotal - coalesce(new.discount_amount, 0);
  new.items_before := coalesce(old.items_before, old.items);
  new.edited_at := now();
  return new;
end $$;
revoke all on function public.um_order_items_edit() from public, anon, authenticated;
create or replace trigger um_order_items_edit before update of items, items_before, edited_at on public.orders
  for each row execute function public.um_order_items_edit();

-- поръчките от сайта не могат да идват с попълнени служебни полета
alter policy "public insert orders" on public.orders
  with check (status = 'new' and admin_note is null and notified_at is null and emailed_at is null
    and done_at is null and review_token is null and review_invited_at is null
    and review_shared_at is null and review_shared_via is null
    and items_before is null and edited_at is null);

-- ============================================================================
--  Писмо „Пратката е изпратена“ (shipped): номерът на товарителницата и линк за проследяване, по веднъж за пратка.
--  Тръгва, когато куриерът приеме пратката (по събитията в shipments), а не при създаването на товарителницата:
--  тя често се прави предния ден и понякога се анулира.
-- ============================================================================
alter table public.email_settings drop constraint if exists email_settings_kind_check;
alter table public.email_settings add constraint email_settings_kind_check check (kind in ('order', 'shipped', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday'));
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('order', 'shipped', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday'));
alter table public.email_log add column if not exists shipment_id uuid references public.shipments (id) on delete set null;
create unique index if not exists email_log_shipped_once on public.email_log (shipment_id) where kind = 'shipped' and status in ('sending', 'sent');
insert into public.email_settings (kind, enabled, options) values ('shipped', true, '{}') on conflict (kind) do nothing;

-- Приетите от куриера пратки без писмо. Приета = има събитие, различно от регистрирането на товарителницата
-- (Спиди: „Получена информация“, Pigeon: „Регистрирана пратка“; Еконт няма такова). Ръчно въведен номер не се
-- проследява → 30 минути след записа, за да може да се поправи. По-стари от 2 дни и доставени не влизат.
-- Неуспешно писмо се опитва пак след час, най-много 5 пъти.
create or replace function public.um_shipped_candidates()
returns table (shipment_id uuid, order_id uuid, order_code text, customer_name text, email text, items jsonb, courier text, number text,
               receiver text, packs smallint, cod_amount numeric, price numeric, currency text, expected_at timestamptz, events jsonb, sent_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, o.id, o.code, o.customer_name, btrim(o.email), o.items, s.courier, s.number,
         s.receiver, s.packs, s.cod_amount, s.price, s.currency, s.expected_at, s.events, a.at
  from public.shipments s
  join public.orders o on o.id = s.order_id
  cross join lateral (
    select case when s.manual then s.created_at + interval '30 minutes'
           else (select min(nullif(e->>'time', '')::timestamptz) from jsonb_array_elements(s.events) e
                  where e->>'text' !~* '^(получена информация|регистрирана)') end as at
  ) a
  where s.env = 'live' and s.cancelled_at is null and not s.final and s.delivered_at is null
    and s.created_at > now() - interval '30 days'
    and nullif(btrim(o.email), '') is not null and o.status <> 'cancelled'
    and a.at <= now() and a.at > now() - interval '2 days'
    and not exists (select 1 from public.email_log l where l.shipment_id = s.id and l.kind = 'shipped'
                     and (l.status in ('sending', 'sent') or l.created_at > now() - interval '1 hour'))
    and (select count(*) from public.email_log l where l.shipment_id = s.id and l.kind = 'shipped') < 5
  order by a.at
$$;
revoke all on function public.um_shipped_candidates() from public, anon, authenticated;
grant execute on function public.um_shipped_candidates() to service_role;

-- статусите се обновяват 4 пъти на ден (shipments-track по-горе) и при отваряне на пратките в панела; писмото тръгва до 10 минути след това
select cron.unschedule(jobid) from cron.job where jobname = 'shipped-emails';
select cron.schedule('shipped-emails', '5,15,25,35,45,55 6-18 * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/emails',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"shipped"}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

-- ============================================================================
--  Изчерпани продукти и списък с чакащите (stock_alerts)
--  sold_out     — продуктът стои в магазина с надпис „Изчерпан“, но не може да се поръча
--  restocked_at — кога последно е станал наличен (попълва го тригерът)
--  Клиентът оставя имейл ИЛИ телефон. На имейлите писмото (вид stock) тръгва само, около 3–8 минути след като
--  продуктът стане наличен — за да може грешно превключване да се върне. На телефоните се обажда собственикът
--  (раздел „Чакат наличност“ в панела).
-- ============================================================================
alter table public.products add column if not exists sold_out boolean not null default false;
alter table public.products add column if not exists restocked_at timestamptz;

create or replace function public.um_product_restocked()
returns trigger language plpgsql set search_path = public as $$
begin
  new.restocked_at := case when new.active and not new.sold_out and not (old.active and not old.sold_out) then now() else old.restocked_at end;
  return new;
end $$;
revoke all on function public.um_product_restocked() from public, anon, authenticated;
create or replace trigger um_product_restocked before update on public.products for each row execute function public.um_product_restocked();

create table if not exists public.stock_alerts (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  product_id  uuid not null references public.products (id) on delete cascade,
  email       text check (char_length(email) <= 160),
  phone       text check (char_length(phone) <= 20),
  notified_at timestamptz,                                   -- писмото е пратено / собственикът е отбелязал, че се е обадил
  check ((email is null) <> (phone is null))
);
-- един и същ човек чака даден продукт само веднъж
create unique index if not exists stock_alerts_email_once on public.stock_alerts (product_id, email) where notified_at is null and email is not null;
create unique index if not exists stock_alerts_phone_once on public.stock_alerts (product_id, phone) where notified_at is null and phone is not null;
alter table public.stock_alerts enable row level security;
revoke all on public.stock_alerts from anon, authenticated;
grant select, update, delete on public.stock_alerts to authenticated;
drop policy if exists "admin all stock_alerts" on public.stock_alerts;
create policy "admin all stock_alerts" on public.stock_alerts for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Записване от сайта. Посетителите нямат достъп до таблицата, само до тази функция.
-- Отговорът е еднакъв и за вече записан човек, за да не може да се проверява кой чака.
create or replace function public.um_stock_subscribe(p_product uuid, p_contact text)
returns text language plpgsql security definer set search_path = public as $$
declare c text := btrim(coalesce(p_contact, '')); d text; p public.products;
begin
  select * into p from public.products where id = p_product and active;
  if not found then return 'gone'; end if;
  if not p.sold_out then return 'available'; end if;
  -- таван срещу ботове: нормалният брой записвания е далеч под това
  if (select count(*) from public.stock_alerts where created_at > now() - interval '1 hour') >= 100 then return 'busy'; end if;
  if position('@' in c) > 0 then
    c := lower(c);
    if char_length(c) > 160 or c !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+[.][^[:space:]@<>,;]{2,}$' then return 'invalid'; end if;
    insert into public.stock_alerts (product_id, email) values (p_product, c) on conflict do nothing;
  else
    if c !~ '^[+]?[0-9 ()/.-]+$' then return 'invalid'; end if;
    d := regexp_replace(c, '[^0-9+]', '', 'g');
    d := regexp_replace(d, '^(00359|[+]359|359)0?', '0');       -- +359 88… → 088…
    if d !~ '^(0[0-9]{8,9}|([+]|00)[0-9]{8,14})$' then return 'invalid'; end if;
    insert into public.stock_alerts (product_id, phone) values (p_product, d) on conflict do nothing;
  end if;
  return 'ok';
end $$;
revoke all on function public.um_stock_subscribe(uuid, text) from public;
grant execute on function public.um_stock_subscribe(uuid, text) to anon, authenticated;

-- Изчерпан продукт не влиза в нова поръчка, дори да е останал в нечия кошница отпреди това.
-- Номерата на редовете са „p-<продукт>-<грамаж>…“. Поръчките, които собственикът променя в панела, не се засягат.
create or replace function public.um_order_sold_out()
returns trigger language plpgsql security definer set search_path = public as $$
declare names text;
begin
  select string_agg(distinct p.name, ', ') into names
    from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) i
    join public.products p on p.id::text = substring(i->>'id' from '^p-([0-9a-f-]{36})')
      or (i->>'id' not like 'p-%' and i->>'name' in (p.name, 'Ябълки ' || p.name))      -- вградените карти, ако базата е закъсняла
   where p.sold_out;
  if names is not null then raise exception 'UM_SOLD_OUT: %', names using errcode = 'P0001', hint = 'Продуктът е изчерпан.'; end if;
  return new;
end $$;
revoke all on function public.um_order_sold_out() from public, anon, authenticated;
create or replace trigger um_order_a_sold_out before insert on public.orders for each row execute function public.um_order_sold_out();

-- писмото „Отново в наличност“ (stock)
alter table public.email_settings drop constraint if exists email_settings_kind_check;
alter table public.email_settings add constraint email_settings_kind_check check (kind in ('order', 'shipped', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday', 'stock'));
alter table public.email_log drop constraint if exists email_log_kind_check;
alter table public.email_log add constraint email_log_kind_check check (kind in ('order', 'shipped', 'withdrawal', 'invite', 'voucher', 'thanks', 'reminder', 'holiday', 'stock'));
alter table public.email_log add column if not exists alert_id uuid references public.stock_alerts (id) on delete set null;
create unique index if not exists email_log_stock_once on public.email_log (alert_id) where kind = 'stock' and status in ('sending', 'sent');
insert into public.email_settings (kind, enabled, options) values ('stock', true, '{}') on conflict (kind) do nothing;

-- Чакащите имейли за вече наличните продукти, по реда на записване. Неуспешно писмо се опитва пак след час, най-много 5 пъти.
create or replace function public.um_stock_candidates()
returns table (alert_id uuid, email text, product_id uuid, name text, category text, image_url text, sale_type text, price numeric, unit_label text)
language sql stable security definer set search_path = public as $$
  select a.id, a.email, p.id, p.name, p.category, p.image_url, p.sale_type, p.price, p.unit_label
  from public.stock_alerts a
  join public.products p on p.id = a.product_id
  where a.notified_at is null and a.email is not null
    and p.active and not p.sold_out and p.restocked_at < now() - interval '3 minutes'
    and not exists (select 1 from public.email_log l where l.alert_id = a.id and (l.status in ('sending', 'sent') or l.created_at > now() - interval '1 hour'))
    and (select count(*) from public.email_log l where l.alert_id = a.id) < 5
  order by a.created_at
$$;
revoke all on function public.um_stock_candidates() from public, anon, authenticated;
grant execute on function public.um_stock_candidates() to service_role;

-- функцията се вика само когато има на кого да се пише
select cron.unschedule(jobid) from cron.job where jobname in ('stock-emails', 'stock-cleanup');
select cron.schedule('stock-emails', '*/5 * * * *', $job$
  select net.http_post(
    url := 'https://cjxmwgnxxxteoodtqjsp.supabase.co/functions/v1/emails',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{"action":"stock"}'::jsonb,
    timeout_milliseconds := 60000
  ) where exists (select 1 from public.um_stock_candidates())
      and exists (select 1 from public.email_settings where kind = 'stock' and enabled);
$job$);
-- Политиката за поверителност: уведомените се пазят 30 дни, чакащите — най-много 1 година
select cron.schedule('stock-cleanup', '50 3 * * *', $job$
  delete from public.stock_alerts where notified_at < now() - interval '30 days' or created_at < now() - interval '1 year';
$job$);
