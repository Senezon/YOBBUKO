export function parsePolygon(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 120000) return null;
  const pairs = value.split(/[\\n;]+/).map((line) => line.trim()).filter(Boolean);
  if (pairs.length < 4 || pairs.length > 2001) return null;
  const points: Array<[number, number]> = [];
  for (const pair of pairs) {
    const match = pair.match(/^(-?\\d+(?:\\.\\d+)?)\\s*,\\s*(-?\\d+(?:\\.\\d+)?)$/);
    if (!match) return null;
    const longitude = Number(match[1]);
    const latitude = Number(match[2]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
        longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return null;
    points.push([longitude, latitude]);
  }
  const first = points[0], last = points[points.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) return null;
  return "SRID=4326;POLYGON((" + points.map(([lng, lat]) => lng + " " + lat).join(",") + "))";
}
