# YOBBUKO mobile app

Expo / React Native application for the YOBBUKO customer and rider experiences on iOS and Android.

## Requirements
- Node.js 20 LTS and npm
- Expo Go for a device preview, or native build tooling for device builds

## Setup
1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the YOBBUKO Supabase project.
3. Set `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` to a Google Maps Android SDK key restricted to the YOBBUKO Android package and signing certificate. The key is injected into the native Android app config at build time; do not use an unrestricted key.
4. Install dependencies with `npm install`.
5. Run `npm start` and scan the QR code with Expo Go.

## Implemented
- French-first YOBBUKO mobile shell.
- Phone-number OTP sign-in and verification using Supabase Auth.
- Persistent mobile auth sessions using AsyncStorage and foreground token refresh.
- Profile and role loaded from the protected `profiles` table; the app does not expose a client-side role switch.
- Customer map-based pickup/drop-off selection and server-calculated XOF fare quotes.
- Customer delivery creation from a valid, unexpired quote, followed by dispatch invocation.
- Quote expiry displayed from the server timestamp and enforced in the mobile UI; expired quotes are cleared before booking.
- Customer delivery history from the authenticated user's own records.
- Rider application through the server-side `apply_as_rider` RPC.
- Rider approval status and online/offline availability through the server-side `set_rider_availability` RPC.
- Rider delivery actions through server-side accept, reject, pickup and time-limited drop-off PIN RPCs.
- Rider delivery completion never reads or exposes the stored PIN hash.

## Configuration still required
- Enable Supabase Phone Auth and configure a supported SMS provider or a verified Auth Send SMS Hook before real OTP sign-in can work. The separate Orange transactional-SMS Edge Function does not automatically configure Supabase Auth OTP delivery.
- Add the YOBBUKO Supabase URL and publishable key to the local `.env`; never place service-role keys or provider secrets in the app.
- Add a restricted Google Maps Android SDK key before producing standalone Android builds; map rendering in a native Android binary is not validated until this key is configured.
- Configure and validate Dakar service-zone boundaries and active fare rules before customers can request quotes; the app rejects locations outside configured zones.
- Complete customer address quality and map UX, realtime tracking, payments, and the operations web console.

## Security notes
- The role shown in the app is read from the database profile and is not user-selectable.
- Rider approval, availability, dispatch acceptance, pickup and delivery completion are enforced by backend RPCs.
- All customer/rider data access remains subject to Supabase RLS.
- Do not accept live orders until SMS, zone/fare setup, payment providers, insurance, and operational/legal launch checks are complete.

## Checks
Run `npm run typecheck` from this directory.
