-- Restrict PostGIS SECURITY DEFINER helper RPCs that are not part of the app API.
-- These revokes are best-effort only: the extension owns these functions, and
-- the migration role may not have sufficient ownership to change their ACLs.
-- Verify with has_function_privilege after deployment; Supabase Support may
-- need to perform this ACL change during the supported PostGIS relocation.
REVOKE ALL ON FUNCTION public.st_estimatedextent(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.st_estimatedextent(text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.st_estimatedextent(text, text, text, boolean) FROM PUBLIC, anon, authenticated;

-- Cover both cash-collection foreign keys flagged by the Supabase performance advisor.
CREATE INDEX IF NOT EXISTS cash_collections_reconciled_by_idx
  ON public.cash_collections (reconciled_by);
CREATE INDEX IF NOT EXISTS cash_collections_rider_id_idx
  ON public.cash_collections (rider_id);
