import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(
  new URL("../supabase/functions/orange-sms-delivery-receipt/index.ts", import.meta.url),
  "utf8",
);

test("Orange receipt callback validates the provider resource against a sent notification", () => {
  assert.match(source, /\.eq\("provider_reference", resourceId\)/);
  assert.match(source, /\.eq\("status", "sent"\)/);
});

test("Orange receipt callback verifies the recipient against the delivery record", () => {
  assert.match(source, /\.select\("id,delivery_id"\)/);
  assert.match(source, /\.select\("recipient_phone"\)/);
  assert.match(source, /delivery\.recipient_phone !== phone\.slice\(4\)/);
  assert.match(source, /Receipt recipient mismatch/);
});

test("receipt persistence occurs only after recipient verification", () => {
  const verification = source.indexOf("delivery.recipient_phone !== phone.slice(4)");
  const persistence = source.indexOf('.from("orange_sms_delivery_receipts").upsert');
  assert.ok(verification >= 0, "recipient verification must exist");
  assert.ok(persistence > verification, "receipt must not be stored before recipient verification");
});

test("Orange receipt callback enforces its payload cap before buffering the full body", () => {
  assert.match(source, /req\.body\?\.getReader\(\)/);
  assert.match(source, /totalBytes \+= value\.byteLength/);
  assert.match(source, /if \(totalBytes > 16_384\)/);
  assert.match(source, /await reader\.cancel\(\)/);
  assert.doesNotMatch(source, /await req\.text\(\)/);
});

test("Orange receipt callback rejects malformed content-length headers", () => {
  assert.match(source, /!\/\^\[0-9\]\+\$\//);
  assert.match(source, /Number\.isSafeInteger\(contentLength\)/);
  assert.match(source, /Invalid content length/);
});
