-- A customer's system: several projects joined as modules B-01, B-02, … that the
-- Code Runner builds into one repo (docs/superpowers/specs/2026-12-09-linked-systems-design.md).
--
-- Written only by the server (team routes, service role). Members of the system's
-- workspace may read it. A project carries its place: system_id and module_seq
-- (1 = B-01). Numbers come from fittbuilder_system_next_seq — one update, so two
-- people adding modules at once can never get the same code — and are never
-- reused: a module's tables (b02_…) may already exist in the customer's system.

create table if not exists fittbuilder_systems (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references fittbuilder_orgs(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  base_project_id uuid not null references fittbuilder_projects(id) on delete restrict,
  last_seq int not null default 1,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists fittbuilder_systems_org_idx on fittbuilder_systems (org_id);

alter table fittbuilder_projects add column if not exists system_id uuid references fittbuilder_systems(id) on delete set null;
alter table fittbuilder_projects add column if not exists module_seq int;
create unique index if not exists fittbuilder_projects_system_seq_uq
  on fittbuilder_projects (system_id, module_seq) where system_id is not null;

alter table fittbuilder_systems enable row level security;

drop policy if exists fittbuilder_systems_select_members on fittbuilder_systems;
create policy fittbuilder_systems_select_members on fittbuilder_systems
  for select using (fittbuilder_is_org_member(org_id, auth.uid()));

-- The next module number of a system, given once.
create or replace function fittbuilder_system_next_seq(sid uuid) returns int
  language sql security definer set search_path = public as $$
    update fittbuilder_systems set last_seq = last_seq + 1, updated_at = now()
    where id = sid
    returning last_seq;
  $$;

revoke all on function fittbuilder_system_next_seq(uuid) from public, anon, authenticated;
grant execute on function fittbuilder_system_next_seq(uuid) to service_role;

notify pgrst, 'reload schema';
