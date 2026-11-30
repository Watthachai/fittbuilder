-- An edition can be renamed or removed (case #52, 0.131.0).
--
-- 0069 kept editions add-only. People keep a few to compare, then want the ones
-- they will not use gone, and a name typed in a hurry put right. What an edition
-- says still never changes: only its name may, so going back to one still brings
-- back exactly what was kept.
--
-- Whoever may keep an edition may rename or remove one, as with the document.

-- Only the name can be updated. Any other column is refused by its privilege
-- before a policy is read; the server's own role is not affected.
revoke update on fittbuilder_doc_editions from anon, authenticated;
grant update (label) on fittbuilder_doc_editions to authenticated;

drop policy if exists doc_editions_update on fittbuilder_doc_editions;
create policy doc_editions_update on fittbuilder_doc_editions
  for update using (fittbuilder_can_edit_project(project_id, auth.uid()))
  with check (fittbuilder_can_edit_project(project_id, auth.uid()));

drop policy if exists doc_editions_delete on fittbuilder_doc_editions;
create policy doc_editions_delete on fittbuilder_doc_editions
  for delete using (fittbuilder_can_edit_project(project_id, auth.uid()));

notify pgrst, 'reload schema';
