-- Shared "What else do you need?" feedback storage, used by quotedrop, planmeter and agentconfig
-- alike (all three apps ship this identical file). Every statement is idempotent/guarded so it
-- applies cleanly regardless of which app's copy runs first against the shared Supabase project.
-- NOT applied by the app itself — Jarvis applies it manually via the Supabase tool.

create schema if not exists app_private;

create table if not exists public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  app text not null check (app in ('quotedrop', 'planmeter', 'agentconfig')),
  message text not null check (char_length(message) between 1 and 2000),
  email text check (email is null or char_length(email) <= 254),
  name text check (name is null or char_length(name) <= 100),
  page text check (page is null or char_length(page) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists app_feedback_app_created_idx on public.app_feedback (app, created_at desc);

-- Rate-limit ledger (private schema, never exposed to PostgREST) — one row per accepted submission.
create table if not exists app_private.feedback_rate (
  id bigserial primary key,
  app text not null,
  created_at timestamptz not null default now()
);
create index if not exists feedback_rate_app_idx on app_private.feedback_rate (app, created_at desc);
alter table app_private.feedback_rate enable row level security;
revoke all on app_private.feedback_rate from anon, authenticated;

-- Max 5 submissions per minute, per app, enforced globally (not per visitor) so the free-text
-- form can't be used to spam the table even from many different IPs.
create or replace function app_private.app_feedback_before_insert()
returns trigger language plpgsql security definer set search_path = app_private, public as $$
declare n int;
begin
  select count(*) into n from app_private.feedback_rate where app = new.app and created_at > now() - interval '1 minute';
  if n >= 5 then
    raise exception 'rate_limited: too many feedback submissions, try again in a minute' using errcode = 'P0001';
  end if;
  insert into app_private.feedback_rate (app) values (new.app);
  delete from app_private.feedback_rate where created_at < now() - interval '1 day';
  new.created_at := now();
  return new;
end $$;
revoke all on function app_private.app_feedback_before_insert() from public, anon, authenticated;
drop trigger if exists app_feedback_before_insert_trg on public.app_feedback;
create trigger app_feedback_before_insert_trg before insert on public.app_feedback
  for each row execute function app_private.app_feedback_before_insert();

alter table public.app_feedback enable row level security;
revoke all on public.app_feedback from anon, authenticated;

-- Insert-only: no select/update/delete for anon or authenticated. Only an admin (service role,
-- via the Supabase dashboard/SQL editor) can read these — never exposed through the app itself.
grant insert (app, message, email, name, page) on public.app_feedback to anon, authenticated;

drop policy if exists app_feedback_insert on public.app_feedback;
create policy app_feedback_insert on public.app_feedback for insert to anon, authenticated
  with check (true);
