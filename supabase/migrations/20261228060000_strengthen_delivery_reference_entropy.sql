-- Increase delivery reference entropy to 64 bits to keep collisions negligible
-- as the platform grows. The unique constraint remains the final safeguard.
CREATE OR REPLACE FUNCTION public.generate_delivery_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.public_reference IS NULL OR btrim(NEW.public_reference) = '' THEN
    NEW.public_reference := 'YB-' || upper(encode(extensions.gen_random_bytes(8), 'hex'));
  END IF;
  RETURN NEW;
END;
$function$;
