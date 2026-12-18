-- =========================================================
-- 861 机器学习 · 资料阅读室
-- Supabase schema / RLS / private Storage (A1)
-- ---------------------------------------------------------
-- 在 Supabase Dashboard → SQL Editor 中整段执行。
-- 执行后：
--   1) Authentication → Users 创建/邀请用户；
--   2) 把管理员账号的 profiles.role 改为 admin；
--   3) 运行 scripts/upload-pdfs.mjs 上传 PDF 并写入 documents。
-- 注意：service_role key 只用于本地上传脚本，绝不写入前端。
-- =========================================================

create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  student_id text unique,
  display_name text,
  role text not null default 'viewer' check (role in ('admin', 'viewer')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- 新 Auth 用户自动建 profile；默认 viewer，管理员在 Dashboard 改 role。
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- 回填执行 SQL 之前已经存在的 Auth 用户
insert into public.profiles (id, email, display_name)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'display_name', split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

-- ---------- documents ----------
create table if not exists public.documents (
  id text primary key,
  title text not null,
  storage_path text not null unique,
  pages integer not null default 0 check (pages >= 0),
  checksum text,
  created_at timestamptz not null default now()
);

-- ---------- per-user document ACL ----------
create table if not exists public.document_acl (
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id text not null references public.documents(id) on delete cascade,
  can_view boolean not null default true,
  can_download boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, document_id)
);

create index if not exists document_acl_user_idx on public.document_acl (user_id);

-- ---------- audit ----------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  document_id text,
  action text not null check (action in ('login', 'open', 'download', 'logout')),
  page integer,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_created_idx on public.audit_log (created_at desc);
create index if not exists audit_log_user_idx on public.audit_log (user_id, created_at desc);

-- ---------- helper ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
      and (expires_at is null or expires_at > now())
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- ---------- grants (RLS still applies) ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.document_acl to authenticated;
grant select, insert, update, delete on public.audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 上传脚本使用 service_role；新版 sb_secret_ key 同样映射到该角色。
-- service_role 绕过 RLS，但仍需要表级 GRANT。
grant usage on schema public to service_role;
grant all privileges on table public.profiles, public.documents, public.document_acl, public.audit_log to service_role;
grant all privileges on all sequences in schema public to service_role;

-- ---------- RLS: profiles ----------
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin"
on public.profiles for select
to authenticated
using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
on public.profiles for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------- RLS: documents ----------
alter table public.documents enable row level security;

drop policy if exists "documents_select_by_acl" on public.documents;
create policy "documents_select_by_acl"
on public.documents for select
to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.document_acl a
    join public.profiles p on p.id = a.user_id
    where a.document_id = documents.id
      and a.user_id = auth.uid()
      and a.can_view
      and p.status = 'active'
      and (p.expires_at is null or p.expires_at > now())
  )
);

drop policy if exists "documents_admin_all" on public.documents;
create policy "documents_admin_all"
on public.documents for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------- RLS: document_acl ----------
alter table public.document_acl enable row level security;

drop policy if exists "acl_select_self_or_admin" on public.document_acl;
create policy "acl_select_self_or_admin"
on public.document_acl for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

drop policy if exists "acl_admin_write" on public.document_acl;
create policy "acl_admin_write"
on public.document_acl for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------- RLS: audit ----------
alter table public.audit_log enable row level security;

drop policy if exists "audit_insert_self" on public.audit_log;
create policy "audit_insert_self"
on public.audit_log for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "audit_select_self_or_admin" on public.audit_log;
create policy "audit_select_self_or_admin"
on public.audit_log for select
to authenticated
using (user_id = auth.uid() or public.is_admin());

-- ---------- private Storage bucket ----------
insert into storage.buckets (id, name, public)
values ('drm861', 'drm861', false)
on conflict (id) do update set public = false;

-- 只有被 ACL 授权的登录用户可以读取对象；
-- 管理员可上传/替换/删除对象。
drop policy if exists "drm861_read_by_acl" on storage.objects;
create policy "drm861_read_by_acl"
on storage.objects for select
to authenticated
using (
  bucket_id = 'drm861'
  and (
    public.is_admin()
    or exists (
      select 1
      from public.documents d
      join public.document_acl a on a.document_id = d.id
      join public.profiles p on p.id = a.user_id
      where d.storage_path = storage.objects.name
        and a.user_id = auth.uid()
        and a.can_view
        and p.status = 'active'
        and (p.expires_at is null or p.expires_at > now())
    )
  )
);

drop policy if exists "drm861_admin_write" on storage.objects;
create policy "drm861_admin_write"
on storage.objects for all
to authenticated
using (bucket_id = 'drm861' and public.is_admin())
with check (bucket_id = 'drm861' and public.is_admin());

-- ---------- seed document metadata ----------
insert into public.documents (id, title, storage_path, pages) values
  ('notes', '861 机器学习笔记', 'notes.pdf', 315),
  ('basics', '从线性回归到 Transformer', 'basics.pdf', 55),
  ('keypoints', '考点汇总与例题精讲', 'keypoints.pdf', 34),
  ('bank', '861 机器学习题库', 'bank.pdf', 170),
  ('exams', '2025–2026 真题回忆版', 'exams.pdf', 20),
  ('mocks', '模拟试卷（一）～（五）', 'mocks.pdf', 54),
  ('predict', '押题卷（3 套 · 试题版）', 'predict.pdf', 12)
on conflict (id) do update set
  title = excluded.title,
  storage_path = excluded.storage_path,
  pages = excluded.pages;

-- =========================================================
-- 管理员初始化（示例，按实际邮箱修改后执行）
-- =========================================================
-- update public.profiles
-- set role = 'admin'
-- where email = 'admin@example.com';

-- 给某位 viewer 授权全部 7 份资料：
-- insert into public.document_acl (user_id, document_id, can_view, can_download)
-- select p.id, d.id, true, true
-- from public.profiles p
-- cross join public.documents d
-- where p.email = 'student@example.com'
-- on conflict (user_id, document_id) do update
-- set can_view = excluded.can_view,
--     can_download = excluded.can_download;

-- 只授权单份资料：
-- insert into public.document_acl (user_id, document_id, can_view, can_download)
-- select p.id, 'notes', true, true
-- from public.profiles p
-- where p.email = 'student@example.com'
-- on conflict (user_id, document_id) do update
-- set can_view = excluded.can_view,
--     can_download = excluded.can_download;
