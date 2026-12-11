-- A project's place in a system (system_id, module_seq) is written only by the
-- system routes, which use the service role. A signed-in user may edit their
-- project's row under RLS, so without this a user could point a project at
-- another workspace's system. The build route also checks the workspace
-- (lib/systems-server.ts moduleContext); this keeps the row itself honest.

create or replace function fittbuilder_guard_system_fields() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if auth.role() in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and (new.system_id is not null or new.module_seq is not null) then
      raise exception 'system_id and module_seq are set by the server only';
    end if;
    if tg_op = 'UPDATE' and (new.system_id is distinct from old.system_id or new.module_seq is distinct from old.module_seq) then
      raise exception 'system_id and module_seq are set by the server only';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists fittbuilder_projects_system_fields on fittbuilder_projects;
create trigger fittbuilder_projects_system_fields
  before insert or update on fittbuilder_projects
  for each row execute function fittbuilder_guard_system_fields();
