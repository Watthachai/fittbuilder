-- A module whose code lives at the Code Runner: moved on there by FITTCORE change
-- requests or merged in by hand, so FITT Builder's prototype is older than the real
-- code and a send would roll that work back. The send route refuses such a project
-- and the system page shows it; only the team marks it (system routes, service role).

alter table fittbuilder_projects add column if not exists crn_owned boolean not null default false;

-- crn_owned is the server's to write, like the project's place in a system (0074, 0076).
create or replace function fittbuilder_guard_system_fields() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if auth.role() in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and (new.system_id is not null or new.module_seq is not null or new.module_kind is not null or new.crn_owned) then
      raise exception 'system_id, module_kind, module_seq and crn_owned are set by the server only';
    end if;
    if tg_op = 'UPDATE' and (
      new.system_id is distinct from old.system_id
      or new.module_seq is distinct from old.module_seq
      or new.module_kind is distinct from old.module_kind
      or new.crn_owned is distinct from old.crn_owned
    ) then
      raise exception 'system_id, module_kind, module_seq and crn_owned are set by the server only';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
