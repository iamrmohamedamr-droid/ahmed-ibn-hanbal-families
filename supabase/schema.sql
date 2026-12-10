-- تحديث آمن لقاعدة البيانات الموجودة: لا يحذف جدول الأسر ولا أي سجل حالي.
-- نفّذ الملف مرة واحدة من Supabase SQL Editor بعد أخذ نسخة احتياطية.

-- إضافة عمود الأبناء بصيغة JSON دون المساس بالبيانات القديمة.
alter table public.families
  add column if not exists children jsonb not null default '[]'::jsonb;

-- جدول صلاحيات داخلي. لا توجد واجهة تسمح للمستخدم بترقية نفسه.
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','employee')),
  created_at timestamptz not null default now()
);
alter table public.user_roles enable row level security;

-- المستخدم يقرأ دوره فقط، ولا يستطيع إنشاء أو تعديل أدوار بنفسه.
drop policy if exists "users read own role" on public.user_roles;
create policy "users read own role" on public.user_roles
  for select to authenticated using (user_id = auth.uid());

-- سياسات الأسر: القراءة والإضافة والتعديل للمستخدمين المسجلين.
-- حذف السياسة القديمة العامة إن كانت موجودة.
drop policy if exists "delete families" on public.families;
drop policy if exists "authenticated users can delete families" on public.families;
drop policy if exists "read families" on public.families;
drop policy if exists "insert families" on public.families;
drop policy if exists "update families" on public.families;
drop policy if exists "authenticated users can read families" on public.families;
drop policy if exists "authenticated users can insert families" on public.families;
drop policy if exists "authenticated users can update families" on public.families;

create policy "read families" on public.families
  for select to authenticated using (true);
create policy "insert families" on public.families
  for insert to authenticated with check (true);
create policy "update families" on public.families
  for update to authenticated using (true) with check (true);
create policy "admin delete families" on public.families
  for delete to authenticated
  using (exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'admin'));

-- تحديث تاريخ آخر تعديل تلقائيًا.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists families_updated_at on public.families;
create trigger families_updated_at before update on public.families
for each row execute procedure public.set_updated_at();

-- بعد إنشاء حساب الأدمن من Authentication > Users، نفّذ هذا الأمر
-- مع استبدال البريد ببريد حساب الأدمن الفعلي:
-- insert into public.user_roles (user_id, role)
-- select id, 'admin' from auth.users where email = 'ADMIN_EMAIL_HERE'
-- on conflict (user_id) do update set role = 'admin';
--
-- لإضافة موظف:
-- insert into public.user_roles (user_id, role)
-- select id, 'employee' from auth.users where email = 'EMPLOYEE_EMAIL_HERE'
-- on conflict (user_id) do update set role = 'employee';
