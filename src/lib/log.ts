/** One structured JSON line per lifecycle event. Ids and timings only: never images or personal data. */
export function log(event: string, fields: Record<string, string | number | boolean | null | undefined> = {}) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...fields }));
}
