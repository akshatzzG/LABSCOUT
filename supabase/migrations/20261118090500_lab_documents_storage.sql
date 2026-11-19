-- =============================================================================
-- 20261118090500_lab_documents_storage — private verification documents
-- =============================================================================
-- Object layout: `lab-documents/{laboratory_id}/draft/{uuid}.{ext}`.
--
-- The first path segment is the tenancy boundary. The bucket refuses anything
-- that is not a PDF, JPEG or PNG under 5 MB, and the submission RPC re-reads the
-- stored metadata rather than trusting the client.
--
-- There is deliberately no UPDATE policy: a document is evidence. Replacement
-- happens by uploading a new object and resubmitting, which creates a new
-- verification version. DELETE is limited to objects that no
-- `laboratory_documents` row references, so submitted evidence cannot be erased
-- by the laboratory.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lab-documents',
  'lab-documents',
  false,
  5242880,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy lab_documents_insert_member
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'lab-documents'
    and private.is_lab_member(
      private.try_uuid((storage.foldername(name))[1]),
      array['owner', 'manager']::public.lab_member_role[]
    )
  );

create policy lab_documents_select_member
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'lab-documents'
    and private.is_lab_member(private.try_uuid((storage.foldername(name))[1]))
  );

create policy lab_documents_select_admin
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'lab-documents' and private.is_admin());

create policy lab_documents_delete_unsubmitted
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'lab-documents'
    and private.is_lab_member(
      private.try_uuid((storage.foldername(name))[1]),
      array['owner', 'manager']::public.lab_member_role[]
    )
    and not exists (
      select 1
      from public.laboratory_documents d
      where d.storage_path = storage.objects.name
    )
  );
