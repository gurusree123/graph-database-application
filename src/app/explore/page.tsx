"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useState, useEffect, useCallback, Suspense, lazy } from "react";
import Link from "next/link";
import type { GraphData } from "@/components/ForceGraph";

const ForceGraph = lazy(() => import("@/components/ForceGraph"));

const SAMPLE_QUERIES = [
  {
    label: "All movies",
    cypher:
      "MATCH (m:Movie) RETURN m.title AS title, m.released AS released ORDER BY m.released DESC LIMIT 20",
  },
  {
    label: "Actors & movies",
    cypher:
      "MATCH (p:Person)-[r:ACTED_IN]->(m:Movie) RETURN p, r, m LIMIT 40",
  },
  {
    label: "Directors",
    cypher:
      "MATCH (p:Person)-[r:DIRECTED]->(m:Movie) RETURN p, r, m LIMIT 30",
  },
  {
    label: "Tom Hanks network",
    cypher:
      'MATCH (p:Person {name:"Tom Hanks"})-[r]->(m:Movie) RETURN p, r, m',
  },
  {
    label: "Co-actors (Tom Hanks)",
    cypher:
      'MATCH (p:Person {name:"Tom Hanks"})-[r1:ACTED_IN]->(m:Movie)<-[r2:ACTED_IN]-(co:Person) RETURN p, r1, m, r2, co LIMIT 30',
  },
  {
    label: "Keanu Reeves movies",
    cypher:
      'MATCH (p:Person {name:"Keanu Reeves"})-[r]->(m:Movie) RETURN p, r, m',
  },
  {
    label: "Shortest path",
    cypher:
      'MATCH p=shortestPath((a:Person {name:"Kevin Bacon"})-[*]-(b:Person {name:"Tom Hanks"})) RETURN p',
  },
];

type Row = Record<string, unknown>;

function stringify(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "object") {
    const o = val as Record<string, unknown>;
    if (o._type === "node") {
      const props = o.properties as Record<string, unknown>;
      return String(props.name ?? props.title ?? JSON.stringify(props));
    }
    if (o._type === "relationship") return `[${o.type}]`;
    if (o._type === "path") return `(path: ${(o.nodes as unknown[]).length / 2 + 1} nodes)`;
    return JSON.stringify(val);
  }
  return String(val);
}

type ViewMode = "graph" | "table";

function ExploreInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [cypher, setCypher] = useState(
    searchParams.get("query") ?? SAMPLE_QUERIES[0].cypher
  );
  const [rows, setRows] = useState<Row[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [graph, setGraph] = useState<GraphData>({ nodes: [], edges: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ran, setRan] = useState(false);
  const [view, setView] = useState<ViewMode>("graph");
  const [activeQuery, setActiveQuery] = useState<string | null>(null);

  const runQuery = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    setRan(false);
    try {
      const res = await fetch("/api/graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cypher: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unknown error");
        setRows([]);
        setColumns([]);
        setGraph({ nodes: [], edges: [] });
      } else {
        const r: Row[] = data.rows ?? [];
        const cols = r.length > 0 ? Object.keys(r[0]) : [];
        setRows(r);
        setColumns(cols);
        setGraph(data.graph ?? { nodes: [], edges: [] });
        setRan(true);
        // Auto-switch to table if no graph data came back
        if ((data.graph?.nodes?.length ?? 0) === 0) setView("table");
        else setView("graph");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const q = searchParams.get("query");
    if (q) {
      setCypher(q);
      runQuery(q);
    } else {
      runQuery(SAMPLE_QUERIES[0].cypher);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActiveQuery(null);
    router.replace(`/explore?query=${encodeURIComponent(cypher)}`);
    runQuery(cypher);
  }

  function selectSample(q: (typeof SAMPLE_QUERIES)[number]) {
    setCypher(q.cypher);
    setActiveQuery(q.label);
    router.replace(`/explore?query=${encodeURIComponent(q.cypher)}`);
    runQuery(q.cypher);
  }

  return (
    <div className="flex flex-col h-screen bg-zinc-50 dark:bg-zinc-950 overflow-hidden">
      {/* Top bar */}
      <header className="shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex items-center gap-3">
        <Link
          href="/"
          className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 transition-colors font-medium text-sm"
        >
          ← Home
        </Link>
        <span className="text-zinc-300 dark:text-zinc-700">|</span>
        <span className="font-semibold text-zinc-900 dark:text-zinc-50 text-sm tracking-tight">
          Film Graph Explorer
        </span>
        <div className="ml-auto flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 p-0.5">
          {(["graph", "table"] as ViewMode[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                view === v
                  ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {v === "graph" ? "⬡ Graph" : "⊞ Table"}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-52 shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col overflow-y-auto">
          <div className="p-3 border-b border-zinc-100 dark:border-zinc-800">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
              Saved Queries
            </p>
          </div>
          <div className="flex flex-col gap-0.5 p-2">
            {SAMPLE_QUERIES.map((q) => (
              <button
                key={q.label}
                onClick={() => selectSample(q)}
                className={`text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                  activeQuery === q.label
                    ? "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 font-medium"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
        </aside>

        {/* Main area */}
        <div className="flex flex-col flex-1 overflow-hidden">
          {/* Query bar */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 flex gap-3 items-end"
          >
            <div className="flex-1 flex flex-col gap-1">
              <label className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500">
                Cypher
              </label>
              <textarea
                value={cypher}
                onChange={(e) => setCypher(e.target.value)}
                rows={2}
                spellCheck={false}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2 font-mono text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="MATCH (m:Movie) RETURN m LIMIT 10"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    handleSubmit(e as unknown as React.FormEvent);
                  }
                }}
              />
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <button
                type="submit"
                disabled={loading || !cypher.trim()}
                className="px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:bg-zinc-700 dark:hover:bg-zinc-300 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                {loading ? "Running…" : "Run  ⌘↵"}
              </button>
              {ran && !loading && (
                <span className="text-xs text-zinc-400">
                  {rows.length} row{rows.length !== 1 ? "s" : ""} · {graph.nodes.length} nodes · {graph.edges.length} edges
                </span>
              )}
            </div>
          </form>

          {/* Error */}
          {error && (
            <div className="shrink-0 mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800 px-4 py-3 text-sm text-red-700 dark:text-red-400 font-mono whitespace-pre-wrap">
              {error}
            </div>
          )}

          {/* Graph view */}
          {view === "graph" && (
            <div className="flex-1 overflow-hidden">
              {loading ? (
                <div className="flex items-center justify-center h-full text-zinc-400 text-sm gap-2">
                  <span className="inline-block w-4 h-4 border-2 border-zinc-300 border-t-zinc-600 rounded-full animate-spin" />
                  Running query…
                </div>
              ) : (
                <Suspense fallback={<div className="flex items-center justify-center h-full text-zinc-400 text-sm">Loading graph…</div>}>
                  <ForceGraph data={graph} />
                </Suspense>
              )}
            </div>
          )}

          {/* Table view */}
          {view === "table" && (
            <div className="flex-1 overflow-auto p-4">
              {loading && (
                <div className="flex items-center gap-2 text-zinc-400 text-sm">
                  <span className="inline-block w-4 h-4 border-2 border-zinc-300 border-t-zinc-600 rounded-full animate-spin" />
                  Running query…
                </div>
              )}
              {!loading && ran && rows.length === 0 && (
                <p className="text-sm text-zinc-400">No results returned.</p>
              )}
              {rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <table className="min-w-full text-sm">
                    <thead className="bg-zinc-100 dark:bg-zinc-800 sticky top-0">
                      <tr>
                        {columns.map((col) => (
                          <th
                            key={col}
                            className="px-4 py-2.5 text-left font-semibold text-zinc-600 dark:text-zinc-300 whitespace-nowrap text-xs uppercase tracking-wide"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {rows.map((row, i) => (
                        <tr
                          key={i}
                          className="bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                        >
                          {columns.map((col) => (
                            <td
                              key={col}
                              className="px-4 py-2 text-zinc-700 dark:text-zinc-300 font-mono whitespace-nowrap max-w-xs truncate text-sm"
                              title={stringify(row[col])}
                            >
                              {stringify(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense>
      <ExploreInner />
    </Suspense>
  );
}
