import { parsePolygon } from "./polygon.ts";

function assertEquals<T>(actual: T, expected: T, message = "Values differ"): void {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

Deno.test("accepts a closed polygon and preserves longitude,latitude order", () => {
  assertEquals(
    parsePolygon(" -17.45,14.70\n-17.40,14.70\n-17.40,14.75\n-17.45,14.70 "),
    "SRID=4326;POLYGON((-17.45 14.7,-17.4 14.7,-17.4 14.75,-17.45 14.7))",
  );
});

Deno.test("accepts semicolon-separated coordinate pairs", () => {
  assertEquals(parsePolygon("1,2;3,2;3,4;1,2"), "SRID=4326;POLYGON((1 2,3 2,3 4,1 2))");
});

Deno.test("rejects unclosed, undersized, malformed and out-of-range polygons", () => {
  assertEquals(parsePolygon("1,2\n3,2\n3,4\n1,4"), null);
  assertEquals(parsePolygon("1,2\n3,2\n1,2"), null);
  assertEquals(parsePolygon("1,2\nnot-a-point\n3,4\n1,2"), null);
  assertEquals(parsePolygon("181,2\n3,2\n3,4\n181,2"), null);
  assertEquals(parsePolygon("1,91\n3,2\n3,4\n1,91"), null);
});

Deno.test("rejects excessive input and more than 2,001 points", () => {
  assertEquals(parsePolygon("x".repeat(120001)), null);
  const points = Array.from({ length: 2002 }, (_, i) => `${i % 180},0`);
  points[2001] = points[0];
  assertEquals(parsePolygon(points.join("\n")), null);
});

Deno.test("accepts the 2,001-point upper bound when closed", () => {
  const points = Array.from({ length: 2001 }, (_, i) => `${i % 180},0`);
  points[2000] = points[0];
  assertEquals(parsePolygon(points.join("\n"))?.startsWith("SRID=4326;POLYGON(("), true);
});
