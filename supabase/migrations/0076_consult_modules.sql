-- Consult modules: a system's modules are B-01, B-02, … and, numbered on their own,
-- C-01, C-02, … (docs/superpowers/specs/2026-12-19-consult-modules-design.md).
-- A C module is a module like any other; only its code and its place in the menu differ.
--
-- A project's place in a system becomes (system_id, module_kind, module_seq). Every
-- module placed before this migration is a B module. Each kind has its own counter on
-- the system, given once through fittbuilder_system_next_seq; codes are never reused.

alter table fittbuilder_projects add column if not exists module_kind text;
alter table fittbuilder_projects drop constraint if exists fittbuilder_projects_module_kind_check;
alter table fittbuilder_projects add constraint fittbuilder_projects_module_kind_check
  check (module_kind is null or module_kind in ('B', 'C'));
update fittbuilder_projects set module_kind = 'B' where system_id is not null and module_kind is null;

drop index if exists fittbuilder_projects_system_seq_uq;
create unique index if not exists fittbuilder_projects_system_kind_seq_uq
  on fittbuilder_projects (system_id, module_kind, module_seq) where system_id is not null;

alter table fittbuilder_systems add column if not exists last_c_seq int not null default 0;

-- The next number of a kind, given once. Anything but 'C' counts B, as before.
drop function if exists fittbuilder_system_next_seq(uuid);
create or replace function fittbuilder_system_next_seq(sid uuid, kind text default 'B') returns int
  language sql security definer set search_path = public as $$
    update fittbuilder_systems
       set last_seq = case when kind = 'C' then last_seq else last_seq + 1 end,
           last_c_seq = case when kind = 'C' then last_c_seq + 1 else last_c_seq end,
           updated_at = now()
     where id = sid
    returning case when kind = 'C' then last_c_seq else last_seq end;
  $$;

revoke all on function fittbuilder_system_next_seq(uuid, text) from public, anon, authenticated;
grant execute on function fittbuilder_system_next_seq(uuid, text) to service_role;

-- module_kind is part of a project's place: the server writes it, never the user (0074).
create or replace function fittbuilder_guard_system_fields() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if auth.role() in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and (new.system_id is not null or new.module_seq is not null or new.module_kind is not null) then
      raise exception 'system_id, module_kind and module_seq are set by the server only';
    end if;
    if tg_op = 'UPDATE' and (
      new.system_id is distinct from old.system_id
      or new.module_seq is distinct from old.module_seq
      or new.module_kind is distinct from old.module_kind
    ) then
      raise exception 'system_id, module_kind and module_seq are set by the server only';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
