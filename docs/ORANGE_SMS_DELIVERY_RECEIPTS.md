# Orange SMS Delivery Receipts

Deploy the `orange-sms-delivery-receipt` Edge Function and apply migration
`20261229120000_orange_sms_delivery_receipts.sql` to the **YOBBUKO Supabase
project**. Do not deploy this to Senezon or another project.

## Orange callback registration

After deployment, register this exact HTTPS endpoint in Orange Developer
(My Apps → the YOBBUKO SMS Senegal subscription → Configure → Configure Callback):

`https://ykzaibnvikdmmjjbcopu.supabase.co/functions/v1/orange-sms-delivery-receipt`

Orange must whitelist the callback URL. The callback receives
`deliveryInfoNotification.callbackData` (the SMS resource ID),
`deliveryInfo.address` (recipient) and `deliveryInfo.deliveryStatus`.
The function validates and stores receipts in a service-role-only table and
returns HTTP 200 after successful persistence.

## Required Orange account-side steps

1. Orange local-team approval of the SMS Senegal API subscription.
2. Approve/whitelist sender name `YOBBUKO` (11 characters maximum).
3. Purchase an SMS bundle and ensure the contract is active with positive balance.
4. Register/whitelist the callback URL above.
5. Copy Client ID and Client Secret from Orange MyApps into the YOBBUKO
   Supabase Edge Function secrets: `ORANGE_CLIENT_ID` and
   `ORANGE_CLIENT_SECRET`.

## Operational validation

Use a controlled test phone number. Send one OTP and one delivery notification,
then confirm Orange's API accepts both. Confirm that the delivery notification's
resource ID is persisted and its receipt is stored. OTP acceptance is verified
from the send response; this callback ledger currently correlates delivery
notifications only. Do not send
test messages to customer numbers without authorization. Orange states receipts
may arrive within 24 hours and exposes statuses including DeliveredToTerminal,
DeliveredToNetwork, DeliveryUncertain, DeliveryImpossible and MessageWaiting.
