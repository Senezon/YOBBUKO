import { createClient } from "npm:@supabase/supabase-js@2";

const allowedStatuses = new Set([
  "DeliveredToNetwork",
  "DeliveryUncertain",
  "DeliveryImpossible",
  "MessageWaiting",
  "DeliveredToTerminal",
]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader !== null) {
    if (!/^[0-9]+$/.test(contentLengthHeader)) {
      return json({ error: "Invalid content length" }, 400);
    }
    const contentLength = Number(contentLengthHeader);
    if (!Number.isSafeInteger(contentLength)) {
      return json({ error: "Invalid content length" }, 400);
    }
    if (contentLength > 16_384) return json({ error: "Payload too large" }, 413);
  }

  // Enforce the cap while streaming. Checking only after req.text() would still
  // allow an unauthenticated caller to make the function buffer an unbounded body.
  let raw: string;
  try {
    const reader = req.body?.getReader();
    if (!reader) {
      raw = "";
    } else {
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > 16_384) {
            await reader.cancel();
            return json({ error: "Payload too large" }, 413);
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      raw = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }

  let body: any;
  try { body = JSON.parse(raw); } catch { return json({ error: "Invalid JSON" }, 400); }

  const notification = body?.deliveryInfoNotification;
  const resourceId = notification?.callbackData;
  const info = notification?.deliveryInfo;
  const phone = info?.address;
  const status = info?.deliveryStatus;

  if (typeof resourceId !== "string" || resourceId.length < 8 || resourceId.length > 200 ||
      typeof phone !== "string" || !/^tel:\+[1-9]\d{7,14}$/.test(phone) ||
      typeof status !== "string" || !allowedStatuses.has(status)) {
    return json({ error: "Invalid delivery receipt" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    console.error("Orange DR endpoint missing server configuration");
    return json({ error: "Server configuration unavailable" }, 500);
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Orange's callback is configured without request authentication. Only accept
  // receipts whose provider resource ID was previously persisted for a sent
  // YOBBUKO delivery notification; this prevents arbitrary receipt injection.
  const { data: sentNotification, error: lookupError } = await admin
    .from("delivery_sms_notifications")
    .select("id,delivery_id")
    .eq("provider_reference", resourceId)
    .eq("status", "sent")
    .limit(1)
    .maybeSingle();

  if (lookupError) {
    console.error("Could not verify Orange SMS resource reference");
    return json({ error: "Receipt verification unavailable" }, 500);
  }
  if (!sentNotification) return json({ error: "Unknown SMS resource" }, 404);

  // A provider resource ID alone is not enough to trust an unauthenticated
  // callback: verify that the reported recipient is the delivery's recorded
  // customer phone before accepting the receipt.
  const { data: delivery, error: deliveryLookupError } = await admin
    .from("deliveries")
    .select("recipient_phone")
    .eq("id", sentNotification.delivery_id)
    .maybeSingle();
  if (deliveryLookupError) {
    console.error("Could not verify Orange SMS recipient");
    return json({ error: "Receipt verification unavailable" }, 500);
  }
  if (!delivery || delivery.recipient_phone !== phone.slice(4)) {
    return json({ error: "Receipt recipient mismatch" }, 403);
  }

  const { error } = await admin.from("orange_sms_delivery_receipts").upsert({
    resource_id: resourceId,
    recipient_phone: phone.slice(4),
    delivery_status: status,
    received_at: new Date().toISOString(),
    payload: { deliveryInfoNotification: notification },
  }, { onConflict: "resource_id,delivery_status" });

  if (error) {
    console.error("Could not persist Orange SMS delivery receipt");
    return json({ error: "Receipt persistence failed" }, 500);
  }

  return json({ ok: true }, 200);
});
