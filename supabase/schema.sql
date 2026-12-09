-- Ajaia Workspace PostgreSQL / Supabase Schema
-- Run this script in the Supabase SQL Editor for your project.
-- Never expose your Supabase service_role key in frontend code; only use the anon key.

-- 1. Profiles table (linked to auth.users; populated automatically via trigger & backfill)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null,
  avatar_color text not null default '#4f46e5',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_profiles_email_lower
  on public.profiles (lower(email));

-- 2. Documents table (JSONB rich-text TipTap state)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Untitled Document',
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  owner_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_owner_id_fkey
    foreign key (owner_id) references public.profiles (id) on delete cascade
);

-- 3. Document shares table (viewer / editor access control)
create table if not exists public.document_shares (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  constraint document_shares_document_id_fkey
    foreign key (document_id) references public.documents (id) on delete cascade,
  constraint document_shares_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade,
  constraint document_shares_document_user_unique
    unique (document_id, user_id)
);

-- Indexes for common query paths
create index if not exists idx_documents_owner_id on public.documents (owner_id);
create index if not exists idx_documents_updated_at on public.documents (updated_at desc);
create index if not exists idx_document_shares_user_id on public.document_shares (user_id);
create index if not exists idx_document_shares_document_id on public.document_shares (document_id);

-- Automatic updated_at maintenance
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists trg_documents_updated_at on public.documents;
create trigger trg_documents_updated_at
before update on public.documents
for each row execute function public.set_updated_at();

-- Prevent client API callers from modifying document ownership or immutable metadata
create or replace function public.protect_document_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') or auth.uid() is not null then
    if new.id is distinct from old.id then
      raise exception 'Document id cannot be modified';
    end if;
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Document owner cannot be modified';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Document created_at cannot be modified';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_document_immutable_columns on public.documents;
create trigger trg_protect_document_immutable_columns
before update on public.documents
for each row execute function public.protect_document_immutable_columns();

-- Prevent client API callers from modifying immutable profile identity fields (id, email, created_at)
create or replace function public.protect_profile_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id then
      raise exception 'Profile id cannot be modified';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Profile email cannot be modified directly';
    end if;
    if new.created_at is distinct from old.created_at then
      raise exception 'Profile created_at cannot be modified';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_immutable_columns on public.profiles;
create trigger trg_protect_profile_immutable_columns
before update on public.profiles
for each row execute function public.protect_profile_immutable_columns();

-- Automatic profile provisioning & email sync for Supabase Auth users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text;
  resolved_name text;
begin
  normalized_email := lower(coalesce(new.email, new.id::text || '@unknown.local'));
  resolved_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(normalized_email, '@', 1), ''),
    'Workspace User'
  );

  insert into public.profiles (id, email, full_name)
  values (new.id, normalized_email, resolved_name)
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function public.handle_new_user();

-- Backfill profiles for any auth.users created before this schema was applied
insert into public.profiles (id, email, full_name)
select
  u.id,
  lower(coalesce(u.email, u.id::text || '@unknown.local')),
  coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(lower(coalesce(u.email, '')), '@', 1), ''),
    'Workspace User'
  )
from auth.users u
on conflict (id) do nothing;

-- Security-definer helpers to avoid RLS recursion across profiles, documents & document_shares
create or replace function public.is_document_owner(target_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.documents d
      where d.id = target_document_id
        and d.owner_id = auth.uid()
    );
$$;

create or replace function public.has_document_share_role(target_document_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.document_shares s
      where s.document_id = target_document_id
        and s.user_id = auth.uid()
        and s.role = any (allowed_roles)
    );
$$;

-- Scope profile visibility strictly to self, owners of shared documents, and collaborators on owned documents
create or replace function public.can_view_profile(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and (
      target_profile_id = auth.uid()
      or exists (
        select 1
        from public.documents d
        join public.document_shares s on s.document_id = d.id
        where d.owner_id = target_profile_id
          and s.user_id = auth.uid()
      )
      or exists (
        select 1
        from public.documents d
        join public.document_shares s on s.document_id = d.id
        where d.owner_id = auth.uid()
          and s.user_id = target_profile_id
      )
    );
$$;

-- Remove deprecated general-purpose email lookup RPC if previously installed
drop function if exists public.lookup_profile_by_email(text);

-- Self-healing profile provisioner for authenticated users (reads auth.users directly; no spoofable params)
create or replace function public.ensure_current_user_profile()
returns table (
  id uuid,
  email text,
  full_name text,
  avatar_color text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
  auth_email text;
  auth_meta jsonb;
  normalized_email text;
  resolved_name text;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select u.email, u.raw_user_meta_data
  into auth_email, auth_meta
  from auth.users u
  where u.id = caller_id;

  if not found then
    raise exception 'Authenticated user record not found' using errcode = 'P0002';
  end if;

  normalized_email := lower(coalesce(auth_email, caller_id::text || '@unknown.local'));
  resolved_name := coalesce(
    nullif(btrim(auth_meta ->> 'full_name'), ''),
    nullif(split_part(normalized_email, '@', 1), ''),
    'Workspace User'
  );

  insert into public.profiles (id, email, full_name)
  values (caller_id, normalized_email, resolved_name)
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name);

  return query
  select p.id, p.email, p.full_name, p.avatar_color
  from public.profiles p
  where p.id = caller_id;
end;
$$;

-- Atomic owner-only document sharing RPC (resolves recipient internally without exposing profile data)
create or replace function public.share_document_by_email(
  target_document_id uuid,
  target_email text,
  share_role text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller_id uuid;
  normalized_email text;
  target_user_id uuid;
begin
  caller_id := auth.uid();
  if caller_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.documents d
    where d.id = target_document_id
      and d.owner_id = caller_id
  ) then
    raise exception 'Only the document owner can manage sharing permissions' using errcode = '42501';
  end if;

  if share_role is null or share_role not in ('viewer', 'editor') then
    raise exception 'Share role must be viewer or editor' using errcode = '22023';
  end if;

  normalized_email := lower(btrim(coalesce(target_email, '')));
  if normalized_email = '' or position('@' in normalized_email) = 0 then
    raise exception 'Please enter a valid collaborator email address' using errcode = '22023';
  end if;

  select p.id
  into target_user_id
  from public.profiles p
  where lower(p.email) = normalized_email
  limit 1;

  if target_user_id is null then
    raise exception 'No user found with email "%"', normalized_email using errcode = 'P0002';
  end if;

  if target_user_id = caller_id then
    raise exception 'You are already the owner of this document' using errcode = '22023';
  end if;

  insert into public.document_shares (document_id, user_id, role)
  values (target_document_id, target_user_id, share_role)
  on conflict (document_id, user_id) do update
    set role = excluded.role;
end;
$$;

-- Restrict RPC & helper function execution strictly to authenticated users
revoke all on function public.is_document_owner(uuid) from public, anon;
grant execute on function public.is_document_owner(uuid) to authenticated;

revoke all on function public.has_document_share_role(uuid, text[]) from public, anon;
grant execute on function public.has_document_share_role(uuid, text[]) to authenticated;

revoke all on function public.can_view_profile(uuid) from public, anon;
grant execute on function public.can_view_profile(uuid) to authenticated;

revoke all on function public.share_document_by_email(uuid, text, text) from public, anon;
grant execute on function public.share_document_by_email(uuid, text, text) to authenticated;

revoke all on function public.ensure_current_user_profile() from public, anon;
grant execute on function public.ensure_current_user_profile() to authenticated;

-- Enable Row Level Security & enforce least-privilege column/table grants
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

revoke all on public.profiles, public.documents, public.document_shares from anon;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_color) on public.profiles to authenticated;
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.document_shares to authenticated;

-- Profiles policies (no unrestricted directory access; scoped to self and active document collaborators)
drop policy if exists "Authenticated users can view profiles" on public.profiles;
drop policy if exists "Users can view own and collaborator profiles" on public.profiles;
create policy "Users can view own and collaborator profiles"
on public.profiles
for select
to authenticated
using (public.can_view_profile(id));

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- Documents policies (no public/anon access; private unless owner or shared)
drop policy if exists "Owners and shared users can view documents" on public.documents;
create policy "Owners and shared users can view documents"
on public.documents
for select
to authenticated
using (
  owner_id = auth.uid()
  or public.has_document_share_role(id, array['viewer', 'editor'])
);

drop policy if exists "Authenticated users can create own documents" on public.documents;
create policy "Authenticated users can create own documents"
on public.documents
for insert
to authenticated
with check (owner_id = auth.uid());

drop policy if exists "Owners and editors can update documents" on public.documents;
create policy "Owners and editors can update documents"
on public.documents
for update
to authenticated
using (
  owner_id = auth.uid()
  or public.has_document_share_role(id, array['editor'])
)
with check (
  owner_id = auth.uid()
  or public.has_document_share_role(id, array['editor'])
);

drop policy if exists "Only owners can delete documents" on public.documents;
create policy "Only owners can delete documents"
on public.documents
for delete
to authenticated
using (owner_id = auth.uid());

-- Document shares policies (only owners manage shares; recipients can view their own share row)
drop policy if exists "Owners and recipients can view document shares" on public.document_shares;
create policy "Owners and recipients can view document shares"
on public.document_shares
for select
to authenticated
using (
  user_id = auth.uid()
  or public.is_document_owner(document_id)
);

drop policy if exists "Only owners can create document shares" on public.document_shares;
create policy "Only owners can create document shares"
on public.document_shares
for insert
to authenticated
with check (
  public.is_document_owner(document_id)
  and user_id <> auth.uid()
);

drop policy if exists "Only owners can update document shares" on public.document_shares;
create policy "Only owners can update document shares"
on public.document_shares
for update
to authenticated
using (public.is_document_owner(document_id))
with check (
  public.is_document_owner(document_id)
  and user_id <> auth.uid()
);

drop policy if exists "Only owners can delete document shares" on public.document_shares;
create policy "Only owners can delete document shares"
on public.document_shares
for delete
to authenticated
using (public.is_document_owner(document_id));
