-- =====================================================================
-- منصة «B2» — مخطط قاعدة البيانات الموحدة (Supabase / PostgreSQL + RLS)
-- B2B Closed Real Estate Network for Licensed Offices in Iraq
-- =====================================================================

-- 1. الامتدادات المطلوبة
create extension if not exists "pgcrypto";

-- 2. الأنواع الثابتة (Enums)
do $$ begin
  create type public.user_role as enum ('office', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.office_status as enum ('pending', 'active', 'suspended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.listing_tx_type as enum ('sale', 'rent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.property_category as enum ('villa', 'apartment', 'commercial', 'office_space', 'land');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.listing_visibility as enum ('private', 'network');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.listing_status as enum ('available', 'reserved', 'closed', 'archived');
exception when duplicate_object then null; end $$;

-- 3. جدول قائمة المحافظات العراقية المعتمدة (Reference Table)
create table if not exists public.governorates (
  code text primary key,
  name_ar text not null unique,
  name_ku text not null,
  name_tk text not null,
  created_at timestamptz not null default now()
);

insert into public.governorates (code, name_ar, name_ku, name_tk) values
  ('baghdad',       'بغداد',       'بەغدا',      'Bağdat'),
  ('erbil',         'أربيل',       'هەولێر',     'Erbil'),
  ('kirkuk',        'كركوك',       'کەرکووک',    'Kerkük'),
  ('sulaymaniyah',  'السليمانية',  'سلێمانی',    'Süleymaniye'),
  ('basra',         'البصرة',      'بەسرە',      'Basra'),
  ('najaf',         'النجف',       'نەجەف',      'Necef'),
  ('karbala',       'كربلاء',      'کەربەلا',    'Kerbela'),
  ('ninawa',        'نينوى',       'نەینەوا',    'Ninova'),
  ('duhok',         'دهوك',        'دهۆک',       'Duhok')
on conflict (code) do nothing;

-- 4. جدول مسؤولي الإدارة (Trusted Admin Allowlist — منع تصعيد الصلاحيات)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  granted_at timestamptz not null default now()
);

-- 5. جدول مكاتب العقارات (مع التثبيت الدائم للمحافظة)
create table if not exists public.offices (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  office_name text not null check (char_length(office_name) between 2 and 120),
  license_number text not null unique check (char_length(license_number) between 3 and 40),
  phone text not null check (char_length(phone) between 7 and 25),
  district text not null default '' check (char_length(district) <= 100),
  governorate_code text not null references public.governorates(code),
  governorate_locked boolean not null default true,
  governorate_locked_at timestamptz not null default now(),
  status public.office_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. جدول العقارات (عزل المكاتب + نطاق المحافظة)
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  office_id uuid not null references public.offices(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  governorate_code text not null references public.governorates(code),
  title text not null check (char_length(title) between 4 and 140),
  description text not null check (char_length(description) between 10 and 2000),
  tx_type public.listing_tx_type not null,
  category public.property_category not null,
  district text not null check (char_length(district) between 2 and 100),
  price_usd numeric(14, 2) not null check (price_usd > 0 and price_usd <= 500000000),
  area_sqm numeric(10, 2) not null check (area_sqm > 0 and area_sqm <= 1000000),
  bedrooms integer not null default 0 check (bedrooms between 0 and 40),
  bathrooms integer not null default 0 check (bathrooms between 0 and 40),
  floors integer not null default 1 check (floors between 1 and 120),
  visibility public.listing_visibility not null default 'network',
  status public.listing_status not null default 'available',
  image_url text not null default '',
  features text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_properties_gov_vis on public.properties (governorate_code, visibility, status);
create index if not exists idx_properties_office on public.properties (office_id);

-- 7. سجل التدقيق الإداري (Audit Logs — لتوثيق أي تعديل استثنائي للمحافظة)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id),
  target_office_id uuid references public.offices(id) on delete set null,
  action text not null check (char_length(action) between 2 and 80),
  previous_governorate text,
  new_governorate text,
  reason text not null check (char_length(reason) between 5 and 500),
  created_at timestamptz not null default now()
);

-- =====================================================================
-- 8. الدوال المساعدة (Security Definer Functions)
-- =====================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

create or replace function public.current_office_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.offices where owner_user_id = auth.uid() and status = 'active' limit 1;
$$;

create or replace function public.current_office_governorate()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select governorate_code from public.offices where owner_user_id = auth.uid() and status = 'active' limit 1;
$$;

-- =====================================================================
-- 9. التثبيت الدائم للمحافظة على مستوى قاعدة البيانات (Hard DB Trigger)
--    يمنع أي مكتب من تغيير محافظته بعد الإنشاء، ويسمح للإدارة فقط بالتدخل.
-- =====================================================================

create or replace function public.enforce_permanent_governorate_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- تحديث الطابع الزمني تلقائياً
  new.updated_at := now();

  -- منع تغيير مالك المكتب
  if new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'لا يمكن تغيير مالك حساب المكتب.';
  end if;

  -- قفل المحافظة الصارم
  if new.governorate_code is distinct from old.governorate_code then
    if not public.is_admin() then
      raise exception 'المحافظة مثبتة بشكل دائم ولا يمكن تعديلها إلا من قبل لوحة الإدارة في الحالات القصوى.';
    end if;
    new.governorate_locked := true;
    new.governorate_locked_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_office_gov_lock on public.offices;
create trigger trg_enforce_office_gov_lock
  before update on public.offices
  for each row
  execute function public.enforce_permanent_governorate_lock();

-- إلزام أن يكون كل عقار جديد ضمن المحافظة المثبتة للمكتب تلقائياً
create or replace function public.enforce_property_governorate_match()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  office_gov text;
  office_owner uuid;
begin
  select governorate_code, owner_user_id
    into office_gov, office_owner
    from public.offices
   where id = new.office_id;

  if office_gov is null then
    raise exception 'المكتب العقاري غير موجود.';
  end if;

  if not public.is_admin() then
    if office_owner is distinct from auth.uid() then
      raise exception 'لا يمكن إضافة أو تعديل عقار لمكتب آخر.';
    end if;
    if new.governorate_code is distinct from office_gov then
      raise exception 'يجب أن يطابق العقار المحافظة المثبتة للمكتب.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_property_gov on public.properties;
create trigger trg_enforce_property_gov
  before insert or update on public.properties
  for each row
  execute function public.enforce_property_governorate_match();

-- =====================================================================
-- 10. تفعيل سياسات عزل الصفوف (Row Level Security - RLS)
-- =====================================================================

alter table public.governorates enable row level security;
alter table public.admin_users enable row level security;
alter table public.offices enable row level security;
alter table public.properties enable row level security;
alter table public.audit_logs enable row level security;

-- المحافظات: قراءة للجميع المسجلين، تعديل للإدارة فقط
create policy "gov_read_authenticated" on public.governorates
  for select to authenticated using (true);
create policy "gov_admin_manage" on public.governorates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- مسؤولو الإدارة: قراءة وإدارة من الإدارة فقط
create policy "admins_only_read" on public.admin_users
  for select to authenticated using (public.is_admin() or user_id = auth.uid());

-- المكاتب العقارية: عزل تام
create policy "offices_select_own_or_admin" on public.offices
  for select to authenticated
  using (owner_user_id = auth.uid() or public.is_admin());

create policy "offices_insert_self_once" on public.offices
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
    and governorate_locked = true
    and status = 'active'
  );

create policy "offices_update_own_non_locked_or_admin" on public.offices
  for update to authenticated
  using (owner_user_id = auth.uid() or public.is_admin())
  with check (owner_user_id = auth.uid() or public.is_admin());

-- العقارات: عزل المكاتب + مشاركة الشبكة المغلقة ضمن نفس المحافظة فقط
create policy "properties_select_isolated_by_gov" on public.properties
  for select to authenticated
  using (
    public.is_admin()
    or owner_user_id = auth.uid()
    or (
      visibility = 'network'
      and status <> 'archived'
      and governorate_code = public.current_office_governorate()
    )
  );

create policy "properties_insert_own_gov_only" on public.properties
  for insert to authenticated
  with check (
    owner_user_id = auth.uid()
    and office_id = public.current_office_id()
    and governorate_code = public.current_office_governorate()
  );

create policy "properties_update_own_or_admin" on public.properties
  for update to authenticated
  using (owner_user_id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      owner_user_id = auth.uid()
      and office_id = public.current_office_id()
      and governorate_code = public.current_office_governorate()
    )
  );

create policy "properties_delete_own_or_admin" on public.properties
  for delete to authenticated
  using (owner_user_id = auth.uid() or public.is_admin());

-- سجلات التدقيق: قراءة وإنشاء من الإدارة فقط
create policy "audit_admin_read" on public.audit_logs
  for select to authenticated using (public.is_admin());
create policy "audit_admin_insert" on public.audit_logs
  for insert to authenticated with check (public.is_admin() and actor_user_id = auth.uid());

-- =====================================================================
-- 11. تفعيل التزامن اللحظي (Supabase Realtime)
-- =====================================================================
alter publication supabase_realtime add table public.properties;
alter publication supabase_realtime add table public.offices;
