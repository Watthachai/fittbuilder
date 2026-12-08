-- Real APIs a demo may call (spec docs/superpowers/specs/2026-12-08-template-api-design.md).
-- A template's connections reach every demo built from it; a project's own come from the
-- studio chat (<api> directive). Shape: lib/skills/api.ts (validated there, not here).
-- No policy change: each column follows its row's existing read/write policies.
alter table fittbuilder_skill_templates add column if not exists apis jsonb;
alter table fittbuilder_projects add column if not exists apis jsonb;

notify pgrst, 'reload schema';
