-- Keep PostGIS reference metadata readable for spatial functions, but never writable by API clients.
-- This is a safe interim hardening while Supabase Support completes the non-destructive
-- relocation of the extension from public to extensions.
revoke insert, update, delete, truncate, references, trigger
  on table public.spatial_ref_sys
  from anon, authenticated;
