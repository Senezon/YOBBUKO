import { readJsonObject } from "./read_json.ts";

Deno.test("accepts a JSON object within the byte limit", async () => {
  const result = await readJsonObject(
    new Request("https://example.test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "ping" }),
    }),
    128,
  );
  if (!result.ok || result.value.action !== "ping") {
    throw new Error("Expected a parsed JSON object");
  }
});

Deno.test("rejects a declared body larger than the limit", async () => {
  const result = await readJsonObject(
    new Request("https://example.test", {
      method: "POST",
      headers: { "content-length": "129" },
      body: "x".repeat(129),
    }),
    128,
  );
  if (result.ok || result.status !== 413) throw new Error("Expected HTTP 413 result");
});

Deno.test("rejects a streamed body larger than the limit without buffering it all", async () => {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"action":"'));
      controller.enqueue(new Uint8Array(64).fill(120));
      controller.close();
    },
  });
  const result = await readJsonObject(
    new Request("https://example.test", { method: "POST", body, duplex: "half" } as RequestInit),
    32,
  );
  if (result.ok || result.status !== 413) throw new Error("Expected HTTP 413 result");
});

Deno.test("rejects malformed JSON, arrays, and invalid UTF-8", async () => {
  for (const body of ["{", "[]", new Uint8Array([0xff, 0xfe])]) {
    const result = await readJsonObject(
      new Request("https://example.test", { method: "POST", body: body as BodyInit }),
      128,
    );
    if (result.ok || result.status !== 400) throw new Error("Expected HTTP 400 result");
  }
});
