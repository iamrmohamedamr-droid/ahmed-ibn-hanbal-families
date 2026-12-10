-- بعد إنشاء الحسابات من Authentication > Users، عدّل البريد ثم نفّذ.
-- تعيين الأدمن:
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'ADMIN_EMAIL_HERE'
on conflict (user_id) do update set role = 'admin';

-- تعيين موظف (عدّل البريد ثم نفّذ هذا الجزء عند الحاجة):
-- insert into public.user_roles (user_id, role)
-- select id, 'employee' from auth.users where email = 'EMPLOYEE_EMAIL_HERE'
-- on conflict (user_id) do update set role = 'employee';
