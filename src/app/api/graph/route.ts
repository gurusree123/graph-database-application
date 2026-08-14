import { NextRequest, NextResponse } from "next/server";
import { runQuery } from "@/lib/neo4j";
import type { GraphNode, GraphEdge, GraphData } from "@/components/ForceGraph";

export async function POST(req: NextRequest) {
  let cypher: string;
  try {
    const body = await req.json();
    cypher = body.cypher;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!cypher || typeof cypher !== "string") {
    return NextResponse.json({ error: "Missing cypher field" }, { status: 400 });
  }

  // Basic safety: block write operations
  const upper = cypher.trim().toUpperCase();
  const forbidden = ["CREATE", "MERGE", "DELETE", "SET", "REMOVE", "DROP", "CALL"];
  for (const kw of forbidden) {
    if (upper.startsWith(kw) || upper.includes(` ${kw} `)) {
      return NextResponse.json(
        { error: `Write operation '${kw}' is not permitted via the API` },
        { status: 403 }
      );
    }
  }

  try {
    const rows = await runQuery(cypher);
    const graph = buildGraph(rows);
    return NextResponse.json({ rows, graph });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

type SerializedNode = { _type: "node"; labels: string[]; properties: Record<string, unknown> };
type SerializedRel = { _type: "relationship"; type: string; properties: Record<string, unknown> };
type SerializedPath = { _type: "path"; nodes: unknown[]; relationships: unknown[] };

function isNode(v: unknown): v is SerializedNode {
  return typeof v === "object" && v !== null && (v as SerializedNode)._type === "node";
}
function isRel(v: unknown): v is SerializedRel {
  return typeof v === "object" && v !== null && (v as SerializedRel)._type === "relationship";
}
function isPath(v: unknown): v is SerializedPath {
  return typeof v === "object" && v !== null && (v as SerializedPath)._type === "path";
}

function nodeLabel(props: Record<string, unknown>): string {
  return String(props.name ?? props.title ?? props.id ?? "node");
}

function buildGraph(rows: Record<string, unknown>[]): GraphData {
  const nodeMap = new Map<string, GraphNode>();
  const edgeSet = new Set<string>();
  const edges: GraphEdge[] = [];

  let nodeSeq = 0;
  // Map from label to stable id within this result
  const labelToId = new Map<string, string>();

  function getNodeId(label: string, group: string): string {
    const key = `${group}:${label}`;
    if (!labelToId.has(key)) labelToId.set(key, String(nodeSeq++));
    return labelToId.get(key)!;
  }

  function addNode(v: SerializedNode): string {
    const group = v.labels[0] ?? "Unknown";
    const label = nodeLabel(v.properties);
    const id = getNodeId(label, group);
    if (!nodeMap.has(id)) {
      nodeMap.set(id, { id, label, group, properties: v.properties });
    }
    return id;
  }

  function processValue(val: unknown) {
    if (isNode(val)) {
      addNode(val);
    } else if (isRel(val)) {
      // standalone relationship — skip (no endpoints)
    } else if (isPath(val)) {
      const pathNodes = val.nodes.filter(isNode);
      const pathRels = val.relationships.filter(isRel);
      const nodeIds = pathNodes.map(addNode);
      pathRels.forEach((rel, i) => {
        const src = nodeIds[i * 2] ?? nodeIds[i];
        const tgt = nodeIds[i * 2 + 1] ?? nodeIds[i + 1];
        if (src !== undefined && tgt !== undefined) {
          const eid = `${src}-${rel.type}-${tgt}`;
          if (!edgeSet.has(eid)) {
            edgeSet.add(eid);
            edges.push({ id: eid, source: src, target: tgt, type: rel.type });
          }
        }
      });
    } else if (Array.isArray(val)) {
      val.forEach(processValue);
    }
  }

  for (const row of rows) {
    const values = Object.values(row);
    // Check for node pairs with a relationship in adjacent columns
    const nodeValues: Array<{ idx: number; id: string }> = [];
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (isNode(v)) {
        const id = addNode(v);
        nodeValues.push({ idx: i, id });
      } else if (isRel(v)) {
        // link previous and next node column
        const prev = nodeValues[nodeValues.length - 1];
        const nextNode = values[i + 1];
        if (prev && isNode(nextNode)) {
          const nextId = addNode(nextNode);
          const eid = `${prev.id}-${v.type}-${nextId}`;
          if (!edgeSet.has(eid)) {
            edgeSet.add(eid);
            edges.push({ id: eid, source: prev.id, target: nextId, type: v.type });
          }
        }
      } else {
        processValue(v);
      }
    }
  }

  return { nodes: Array.from(nodeMap.values()), edges };
}
