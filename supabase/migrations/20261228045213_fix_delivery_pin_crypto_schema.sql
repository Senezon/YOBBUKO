-- Fix delivery PIN verification with an explicit pgcrypto schema reference.
-- SECURITY DEFINER functions use an empty search_path, so extension functions
-- must be schema-qualified at every call site.
CREATE OR REPLACE FUNCTION public.confirm_delivery_dropoff(p_delivery_id uuid, p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_row public.deliveries;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_PIN_FORMAT');
  END IF;

  SELECT * INTO v_row
    FROM public.deliveries
   WHERE id = p_delivery_id
   FOR UPDATE;

  IF NOT FOUND OR v_row.rider_id IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('ok', false, 'code', 'DELIVERY_NOT_ASSIGNED');
  END IF;
  IF v_row.status <> 'picked_up' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_AWAITING_DROPOFF');
  END IF;
  IF v_row.pin_hash IS NULL OR v_row.pin_expires_at IS NULL OR v_row.pin_expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'code', 'PIN_EXPIRED');
  END IF;
  IF v_row.pin_attempts >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'PIN_ATTEMPTS_EXCEEDED');
  END IF;

  IF extensions.crypt(p_pin, v_row.pin_hash) <> v_row.pin_hash THEN
    UPDATE public.deliveries
       SET pin_attempts = pin_attempts + 1
     WHERE id = p_delivery_id
    RETURNING * INTO v_row;

    RETURN jsonb_build_object(
      'ok', false,
      'code', CASE WHEN v_row.pin_attempts >= 5 THEN 'PIN_ATTEMPTS_EXCEEDED' ELSE 'PIN_INCORRECT' END,
      'attempts_remaining', greatest(0, 5 - v_row.pin_attempts)
    );
  END IF;

  UPDATE public.deliveries
     SET status = 'delivered',
         delivered_at = now(),
         pin_hash = NULL,
         pin_expires_at = NULL,
         pin_issued_at = NULL
   WHERE id = p_delivery_id
  RETURNING * INTO v_row;

  UPDATE public.rider_profiles rp
     SET is_available = rp.is_approved
   WHERE rp.user_id = v_uid
     AND NOT EXISTS (
       SELECT 1
         FROM public.deliveries d
        WHERE d.rider_id = v_uid
          AND d.id <> p_delivery_id
          AND d.status IN ('assigned', 'accepted', 'picked_up')
     );

  RETURN jsonb_build_object(
    'ok', true,
    'delivery_id', v_row.id,
    'reference', v_row.public_reference,
    'status', v_row.status,
    'delivered_at', v_row.delivered_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_delivery_dropoff(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_delivery_dropoff(uuid, text) TO authenticated;
