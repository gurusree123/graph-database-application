import neo4j, { Driver } from "neo4j-driver";

let driver: Driver | null = null;

export function getDriver(): Driver {
  if (!driver) {
    const uri = process.env.NEO4J_URI ?? "bolt://localhost:7687";
    const user = process.env.NEO4J_USER ?? "neo4j";
    const password = process.env.NEO4J_PASSWORD ?? "password";
    driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  }
  return driver;
}

export async function runQuery(
  cypher: string,
  params: Record<string, unknown> = {}
) {
  const session = getDriver().session();
  try {
    const result = await session.run(cypher, params);
    return result.records.map((record) => {
      const obj: Record<string, unknown> = {};
      for (const key of record.keys) {
        const val = record.get(key);
        obj[key as string] = serializeValue(val);
      }
      return obj;
    });
  } finally {
    await session.close();
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeValue(val: any): unknown {
  if (val === null || val === undefined) return null;
  // Neo4j Integer
  if (neo4j.isInt(val)) return val.toNumber();
  // Node
  if (val.labels && val.properties) {
    return { _type: "node", labels: val.labels, properties: serializeProps(val.properties) };
  }
  // Relationship
  if (val.type && val.properties && val.start !== undefined) {
    return { _type: "relationship", type: val.type, properties: serializeProps(val.properties) };
  }
  // Path
  if (val.start && val.end && val.segments) {
    return {
      _type: "path",
      nodes: val.segments.flatMap((s: any) => [
        serializeValue(s.start),
        serializeValue(s.end),
      ]),
      relationships: val.segments.map((s: any) => serializeValue(s.relationship)),
    };
  }
  if (Array.isArray(val)) return val.map(serializeValue);
  if (typeof val === "object") return serializeProps(val);
  return val;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function serializeProps(props: Record<string, any>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(props)) {
    out[k] = serializeValue(props[k]);
  }
  return out;
}
