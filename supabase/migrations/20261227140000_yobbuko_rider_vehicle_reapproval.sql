-- Re-approval is required whenever an existing rider changes vehicle type.
-- Reapplying with the same vehicle keeps the current approval state but forces offline.
CREATE OR REPLACE FUNCTION public.apply_as_rider(p_vehicle_type text DEFAULT 'motorcycle'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_vehicle text := lower(coalesce(nullif(btrim(p_vehicle_type),''),'motorcycle'));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_vehicle NOT IN ('motorcycle','scooter','bicycle') THEN
    RAISE EXCEPTION 'Unsupported vehicle type';
  END IF;

  SELECT p.role::text INTO v_role
  FROM public.profiles p
  WHERE p.id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer profile not found';
  END IF;

  IF v_role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot apply as riders';
  END IF;

  IF v_role NOT IN ('customer','rider') THEN
    RAISE EXCEPTION 'Account is not eligible for rider onboarding';
  END IF;

  UPDATE public.profiles
  SET role = 'rider'::public.app_role
  WHERE id = v_uid AND role = 'customer'::public.app_role;

  INSERT INTO public.rider_profiles(user_id,vehicle_type,is_approved,is_available)
  VALUES(v_uid,v_vehicle,false,false)
  ON CONFLICT (user_id) DO UPDATE
  SET is_approved = CASE
        WHEN public.rider_profiles.vehicle_type IS DISTINCT FROM EXCLUDED.vehicle_type
          THEN false
        ELSE public.rider_profiles.is_approved
      END,
      vehicle_type = EXCLUDED.vehicle_type,
      is_available = false;

  RETURN jsonb_build_object(
    'ok',true,
    'role','rider',
    'approved',false,
    'message','Rider application received and awaiting administrator review'
  );
END;
$function$;
