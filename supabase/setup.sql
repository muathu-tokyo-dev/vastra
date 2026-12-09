-- Vastra: cài đặt Supabase (bảng hoạt động, kho ảnh riêng tư, quy tắc phân quyền).
-- Dùng CHUNG project với Giai Điệu: file này chỉ thêm bảng / kho mới mang tên "vastra", không đụng gì tới Giai Điệu.
--
-- Cách dùng: Supabase → SQL Editor → New query → dán toàn bộ file này → Run.
-- Chạy lại nhiều lần vẫn an toàn (không xóa dữ liệu đã có).
--
-- Nguyên tắc bảo mật: mỗi tài khoản chỉ đọc / ghi được hoạt động và ảnh của chính mình.
-- Khóa công khai (publishable) nằm trong web app là bình thường: không đăng nhập thì không đọc được gì.
-- KHÔNG BAO GIỜ đưa khóa bí mật (service_role / secret) vào app hay lên GitHub.

------------------------------------------------------------------------------
-- 1. Bảng hoạt động
--    data: toàn bộ hoạt động dạng JSON (tên, môn, điểm GPS, số liệu, ảnh…)
--    server_at: máy chủ tự ghi giờ mỗi lần thêm / sửa → app chỉ tải về những dòng mới đổi.
--    deleted: hoạt động đã xóa (giữ dấu để các máy khác cũng xóa theo).
------------------------------------------------------------------------------
create table if not exists public.vastra_activities (
  id         uuid primary key,
  owner      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  deleted    boolean not null default false,
  server_at  timestamptz not null default clock_timestamp()
);
create index if not exists vastra_activities_owner_at on public.vastra_activities (owner, server_at);

-- Mỗi lần thêm / sửa: cập nhật server_at, và không cho đổi chủ sở hữu của một dòng.
create or replace function public.vastra_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_at := clock_timestamp();
  if tg_op = 'UPDATE' then new.owner := old.owner; end if;
  return new;
end $$;
drop trigger if exists vastra_touch on public.vastra_activities;
create trigger vastra_touch before insert or update on public.vastra_activities
  for each row execute function public.vastra_touch();

-- Ràng buộc: dữ liệu là một object JSON, không quá ~5 MB mỗi hoạt động.
do $$ begin
  alter table public.vastra_activities add constraint vastra_activities_hop_le check (
    jsonb_typeof(data) = 'object' and pg_column_size(data) < 5000000
  );
exception when duplicate_object then null;
end $$;

------------------------------------------------------------------------------
-- 2. Phân quyền bảng (Row Level Security)
------------------------------------------------------------------------------
alter table public.vastra_activities enable row level security;

revoke all on public.vastra_activities from anon;              -- chưa đăng nhập: không được gì
grant select, insert, update, delete on public.vastra_activities to authenticated;
revoke truncate, references, trigger on public.vastra_activities from authenticated;

drop policy if exists "vastra: chủ sở hữu đọc" on public.vastra_activities;
drop policy if exists "vastra: chủ sở hữu thêm" on public.vastra_activities;
drop policy if exists "vastra: chủ sở hữu sửa" on public.vastra_activities;
drop policy if exists "vastra: chủ sở hữu xóa" on public.vastra_activities;

create policy "vastra: chủ sở hữu đọc" on public.vastra_activities
  for select to authenticated using (owner = (select auth.uid()));
create policy "vastra: chủ sở hữu thêm" on public.vastra_activities
  for insert to authenticated with check (owner = (select auth.uid()));
create policy "vastra: chủ sở hữu sửa" on public.vastra_activities
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "vastra: chủ sở hữu xóa" on public.vastra_activities
  for delete to authenticated using (owner = (select auth.uid()));

------------------------------------------------------------------------------
-- 3. Kho ảnh "vastra" (RIÊNG TƯ): <owner>/photos/<hoạt động>/<ảnh>.jpg
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vastra', 'vastra', false, 10485760, array['image/jpeg'])   -- 10 MB mỗi ảnh (app đã thu nhỏ còn ~300 KB)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "vastra ảnh: chủ sở hữu đọc" on storage.objects;
drop policy if exists "vastra ảnh: chủ sở hữu thêm" on storage.objects;
drop policy if exists "vastra ảnh: chủ sở hữu sửa" on storage.objects;
drop policy if exists "vastra ảnh: chủ sở hữu xóa" on storage.objects;

create policy "vastra ảnh: chủ sở hữu đọc" on storage.objects
  for select to authenticated
  using (bucket_id = 'vastra' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "vastra ảnh: chủ sở hữu thêm" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'vastra' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (storage.foldername(name))[2] = 'photos');
create policy "vastra ảnh: chủ sở hữu sửa" on storage.objects
  for update to authenticated
  using (bucket_id = 'vastra' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'vastra' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (storage.foldername(name))[2] = 'photos');
create policy "vastra ảnh: chủ sở hữu xóa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'vastra' and (storage.foldername(name))[1] = (select auth.uid())::text);
