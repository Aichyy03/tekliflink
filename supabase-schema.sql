-- =====================================================================
-- TeklifLink şeması v1
-- Supabase > SQL Editor > New query: tamamını yapıştırıp "Run" deyin.
-- Tekrar çalıştırılabilir (idempotent) şekilde yazıldı.
--
-- Güvenlik modeli
--  * Giriş yapan kullanıcı yalnızca kendi tekliflerini görür/düzenler (RLS).
--  * Giriş yapmamış müşteri (anon) tabloya HİÇ doğrudan erişemez; yalnızca
--    teklif id'sini (tahmin edilemez UUID) bilerek aşağıdaki 4 fonksiyonu çağırır:
--    get_public_quote, mark_quote_viewed, approve_quote, request_quote_revision.
--  * Sahip yalnızca teklif içeriğini güncelleyebilir. Durum, onay, görüntülenme ve
--    revize alanları istemciden yazılamaz; yalnızca fonksiyonlar değiştirir.
--  * Onay, müşterinin gördüğü içerik sürümüne (content_version) bağlıdır. İçerik
--    değişirse eski onay düşer ve eski sürüm için gelen onay reddedilir.
--  * Plan (free/pro) istemciden değiştirilemez; yalnızca SQL/servis anahtarıyla.
--  * Ücretsiz plan 3 teklif sınırı ve teklif numarası veritabanında uygulanır.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  plan             text not null default 'free' check (plan in ('free', 'pro')),
  quote_seq        integer not null default 0,
  quote_seq_year   integer not null default extract(year from now())::int,
  pro_requested_at timestamptz,
  created_at       timestamptz not null default now()
);

create table if not exists public.quotes (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number         text not null default '',
  title          text not null default '' check (char_length(title) <= 200),
  issuer_name    text not null check (char_length(issuer_name) between 1 and 200),
  issuer_contact text not null default '' check (char_length(issuer_contact) <= 200),
  client_name    text not null check (char_length(client_name) between 1 and 200),
  valid_until    date not null,
  items          jsonb not null default '[]'::jsonb
                 check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100),
  terms          text not null default '' check (char_length(terms) <= 4000),
  status         text not null default 'draft'
                 check (status in ('draft', 'sent', 'viewed', 'approved', 'revision')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  sent_at        timestamptz,
  viewed_at      timestamptz,
  approved_at    timestamptz,
  approved_by    text not null default '' check (char_length(approved_by) <= 120),
  revision_note  text not null default '' check (char_length(revision_note) <= 1000),
  revision_at    timestamptz
);

-- Önceki şemayla kurulmuş veritabanları için.
alter table public.quotes add column if not exists content_version integer not null default 1;

create index if not exists quotes_owner_updated_idx on public.quotes (owner_id, updated_at desc);

-- ---------------------------------------------------------------------
-- Yeni kullanıcı => profil satırı
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bu şemadan önce açılmış hesaplar için profil oluştur.
insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Teklif eklenirken: sahip, plan sınırı, numara
-- ---------------------------------------------------------------------
create or replace function public.quotes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_plan  text;
  v_seq   integer;
  v_year  integer := extract(year from now() at time zone 'Europe/Istanbul')::int;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  insert into public.profiles (id) values (v_uid) on conflict (id) do nothing;

  -- Satırı kilitle: eşzamanlı eklemelerde sayaç ve sınır doğru kalsın.
  select plan into v_plan from public.profiles where id = v_uid for update;

  if v_plan = 'free' then
    select count(*) into v_count from public.quotes where owner_id = v_uid;
    if v_count >= 3 then
      raise exception 'LIMIT_REACHED' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles
     set quote_seq      = case when quote_seq_year = v_year then quote_seq + 1 else 1 end,
         quote_seq_year = v_year
   where id = v_uid
  returning quote_seq into v_seq;

  new.owner_id      := v_uid;
  new.number        := 'TL-' || v_year || '-' || lpad(v_seq::text, 4, '0');
  new.status        := 'draft';
  new.created_at    := now();
  new.updated_at    := now();
  new.sent_at       := null;
  new.viewed_at     := null;
  new.approved_at   := null;
  new.approved_by   := '';
  new.revision_note := '';
  new.revision_at   := null;
  new.content_version := 1;
  return new;
end;
$$;

drop trigger if exists quotes_before_insert on public.quotes;
create trigger quotes_before_insert
  before insert on public.quotes
  for each row execute function public.quotes_before_insert();

-- ---------------------------------------------------------------------
-- Teklif güncellenirken: değişmez alanları koru, updated_at.
-- İçerik değiştiyse sürümü artır; onaylı teklif taslağa, görüntülenmiş teklif
-- "gönderildi" durumuna döner.
-- ---------------------------------------------------------------------
create or replace function public.quotes_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id         := old.id;
  new.owner_id   := old.owner_id;
  new.number     := old.number;
  new.created_at := old.created_at;
  new.updated_at := now();
  new.content_version := old.content_version;

  if (new.title, new.issuer_name, new.issuer_contact, new.client_name, new.valid_until, new.items, new.terms)
     is distinct from
     (old.title, old.issuer_name, old.issuer_contact, old.client_name, old.valid_until, old.items, old.terms)
  then
    new.content_version := old.content_version + 1;
    new.viewed_at       := null;
    if old.status = 'approved' then
      new.status      := 'draft';
      new.approved_at := null;
      new.approved_by := '';
    elsif old.status = 'viewed' then
      new.status := 'sent';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists quotes_before_update on public.quotes;
create trigger quotes_before_update
  before update on public.quotes
  for each row execute function public.quotes_before_update();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.quotes   enable row level security;

drop policy if exists "profiles: kendi profilini oku" on public.profiles;
create policy "profiles: kendi profilini oku" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
-- profiles için insert/update/delete politikası YOK: plan istemciden değiştirilemez.

drop policy if exists "quotes: sahibi okur" on public.quotes;
create policy "quotes: sahibi okur" on public.quotes
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "quotes: sahibi ekler" on public.quotes;
create policy "quotes: sahibi ekler" on public.quotes
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "quotes: sahibi günceller" on public.quotes;
create policy "quotes: sahibi günceller" on public.quotes
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "quotes: sahibi siler" on public.quotes;
create policy "quotes: sahibi siler" on public.quotes
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Ek savunma: anonim rolün tablolara doğrudan yetkisi olmasın.
revoke all on public.quotes   from anon;
revoke all on public.profiles from anon;

-- Sahip yalnızca içerik sütunlarını güncelleyebilir (durum ve onay alanları hariç).
revoke update on public.quotes from authenticated;
grant update (title, issuer_name, issuer_contact, client_name, valid_until, items, terms)
  on public.quotes to authenticated;

-- ---------------------------------------------------------------------
-- Sahip fonksiyonu: teklifi gönderildi olarak işaretle
-- ---------------------------------------------------------------------
create or replace function public.mark_quote_sent(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.quotes
     set status = 'sent', sent_at = now()
   where id = p_id
     and owner_id = auth.uid()
     and status in ('draft', 'revision');
$$;

-- ---------------------------------------------------------------------
-- Müşteri (link) fonksiyonları — security definer, yalnızca id ile tek satır
-- ---------------------------------------------------------------------
create or replace function public.get_public_quote(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id',             q.id,
    'number',         q.number,
    'title',          q.title,
    'issuer_name',    q.issuer_name,
    'issuer_contact', q.issuer_contact,
    'client_name',    q.client_name,
    'valid_until',    q.valid_until,
    'items',          q.items,
    'terms',          q.terms,
    'status',         q.status,
    'created_at',     q.created_at,
    'updated_at',     q.updated_at,
    'approved_at',    q.approved_at,
    'approved_by',    q.approved_by,
    'revision_note',  q.revision_note,
    'revision_at',    q.revision_at,
    'content_version', q.content_version,
    'show_branding',  coalesce(p.plan, 'free') <> 'pro',
    'is_owner',       q.owner_id = auth.uid()
  )
  from public.quotes q
  left join public.profiles p on p.id = q.owner_id
  where q.id = p_id;
$$;

create or replace function public.mark_quote_viewed(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Sahibinin kendi açışı "görüntülendi" sayılmaz.
  update public.quotes
     set status = 'viewed', viewed_at = now()
   where id = p_id
     and status = 'sent'
     and owner_id is distinct from auth.uid();
  return public.get_public_quote(p_id);
end;
$$;

-- Sürüm kontrolü olmayan eski imza kalırsa açık da kalır; kaldır.
drop function if exists public.approve_quote(uuid, text);

create or replace function public.approve_quote(p_id uuid, p_name text, p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.quotes
     set status      = 'approved',
         approved_at = now(),
         approved_by = left(btrim(coalesce(p_name, '')), 120)
   where id = p_id
     and status <> 'approved'
     and content_version = p_version
     and valid_until >= (now() at time zone 'Europe/Istanbul')::date
     and owner_id is distinct from auth.uid();

  if not found then
    if exists (select 1 from public.quotes where id = p_id and content_version is distinct from p_version) then
      raise exception 'QUOTE_CHANGED' using errcode = 'P0001';
    end if;
    raise exception 'QUOTE_NOT_APPROVABLE' using errcode = 'P0001';
  end if;
  return public.get_public_quote(p_id);
end;
$$;

create or replace function public.request_quote_revision(p_id uuid, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
begin
  if char_length(v_note) = 0 or char_length(v_note) > 1000 then
    raise exception 'INVALID_NOTE' using errcode = 'P0001';
  end if;

  update public.quotes
     set status = 'revision', revision_note = v_note, revision_at = now()
   where id = p_id
     and status <> 'approved'
     and owner_id is distinct from auth.uid();

  if not found then
    raise exception 'QUOTE_NOT_REVISABLE' using errcode = 'P0001';
  end if;
  return public.get_public_quote(p_id);
end;
$$;

-- Pro talebi (ödeme altyapısı gelene kadar talep kaydı tutar)
create or replace function public.request_pro()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set pro_requested_at = now() where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- Fonksiyon yetkileri
-- ---------------------------------------------------------------------
revoke all on function public.handle_new_user()                    from public, anon, authenticated;
revoke all on function public.quotes_before_insert()               from public, anon, authenticated;
revoke all on function public.quotes_before_update()               from public, anon, authenticated;
revoke all on function public.get_public_quote(uuid)               from public;
revoke all on function public.mark_quote_viewed(uuid)              from public;
revoke all on function public.mark_quote_sent(uuid)                from public, anon;
revoke all on function public.approve_quote(uuid, text, integer)   from public;
revoke all on function public.request_quote_revision(uuid, text)   from public;
revoke all on function public.request_pro()                        from public, anon;

grant execute on function public.get_public_quote(uuid)             to anon, authenticated;
grant execute on function public.mark_quote_viewed(uuid)            to anon, authenticated;
grant execute on function public.mark_quote_sent(uuid)              to authenticated;
grant execute on function public.approve_quote(uuid, text, integer) to anon, authenticated;
grant execute on function public.request_quote_revision(uuid, text) to anon, authenticated;
grant execute on function public.request_pro()                      to authenticated;

-- ---------------------------------------------------------------------
-- Bir kullanıcıyı elle Pro yapmak için (ödeme gelene kadar):
--   update public.profiles set plan = 'pro'
--   where id = (select id from auth.users where email = 'musteri@ornek.com');
-- ---------------------------------------------------------------------
