-- pgcrypto is installed in extensions; qualify the delivery reference generator.
-- Without this, the BEFORE INSERT trigger cannot resolve gen_random_bytes
-- after the extension relocation and every customer booking fails.
CREATE OR REPLACE FUNCTION public.generate_delivery_reference()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.public_reference IS NULL OR btrim(NEW.public_reference) = '' THEN
    NEW.public_reference := 'YB-' || upper(substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 8));
  END IF;
  RETURN NEW;
END;
$function$;
