import Link from "next/link";

type Stats = {
  movies: number;
  people: number;
  relationships: number;
  topActors: { name: string; movies: number }[];
  topDirectors: { name: string; movies: number }[];
};

async function getStats(): Promise<Stats | null> {
  try {
    const base =
      process.env.NEXT_PUBLIC_BASE_URL ??
      `http://localhost:${process.env.PORT ?? 3000}`;
    const res = await fetch(`${base}/api/stats`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export default async function Home() {
  const stats = await getStats();

  return (
    <div className="min-h-full bg-white dark:bg-zinc-950">
      {/* Header */}
      <header className="border-b border-zinc-100 dark:border-zinc-800 px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">🎬</span>
          <span className="font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Film Graph
          </span>
        </div>
        <Link
          href="/explore"
          className="px-4 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors"
        >
          Open Explorer →
        </Link>
      </header>

      <main className="max-w-4xl mx-auto px-8 py-16 flex flex-col gap-16">
        {/* Hero */}
        <section className="flex flex-col gap-4">
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
            Explore films as a<br />
            <span className="text-blue-600 dark:text-blue-400">knowledge graph</span>
          </h1>
          <p className="text-lg text-zinc-500 dark:text-zinc-400 max-w-xl leading-relaxed">
            Query relationships between movies, directors, and actors using
            Cypher. See results as a live force-directed graph or a data table.
          </p>
          <div className="flex gap-3 pt-2">
            <Link
              href="/explore"
              className="px-5 py-2.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors"
            >
              Open Explorer
            </Link>
            <Link
              href='/explore?query=MATCH+%28p%3APerson%29-%5Br%3AACTED_IN%5D-%3E%28m%3AMovie%29+RETURN+p%2C+r%2C+m+LIMIT+40'
              className="px-5 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              View sample graph
            </Link>
          </div>
        </section>

        {/* Stats */}
        {stats ? (
          <section className="grid grid-cols-3 gap-4">
            {[
              { label: "Movies", value: stats.movies },
              { label: "People", value: stats.people },
              { label: "Relationships", value: stats.relationships },
            ].map(({ label, value }) => (
              <div
                key={label}
                className="rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-6 py-5"
              >
                <p className="text-3xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
                  {value.toLocaleString()}
                </p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{label}</p>
              </div>
            ))}
          </section>
        ) : (
          <section className="rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 px-5 py-4 text-sm text-amber-700 dark:text-amber-400">
            Could not reach Neo4j — set <code className="font-mono">NEO4J_URI</code>,{" "}
            <code className="font-mono">NEO4J_USER</code>, and{" "}
            <code className="font-mono">NEO4J_PASSWORD</code> in{" "}
            <code className="font-mono">.env.local</code> then restart the dev server.
          </section>
        )}

        {/* Top actors / directors */}
        {stats && (
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-4">
                Most-filmed actors
              </h2>
              <ol className="flex flex-col gap-2">
                {stats.topActors.map((a, i) => (
                  <li key={a.name} className="flex items-center gap-3">
                    <span className="text-xs font-mono text-zinc-300 dark:text-zinc-600 w-4 shrink-0">
                      {i + 1}
                    </span>
                    <Link
                      href={`/explore?query=${encodeURIComponent(
                        `MATCH (p:Person {name:"${a.name}"})-[r]->(m:Movie) RETURN p, r, m`
                      )}`}
                      className="flex-1 text-sm text-zinc-800 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate"
                    >
                      {a.name}
                    </Link>
                    <span className="text-xs text-zinc-400 shrink-0">
                      {a.movies} film{a.movies !== 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-4">
                Most-filmed directors
              </h2>
              <ol className="flex flex-col gap-2">
                {stats.topDirectors.map((d, i) => (
                  <li key={d.name} className="flex items-center gap-3">
                    <span className="text-xs font-mono text-zinc-300 dark:text-zinc-600 w-4 shrink-0">
                      {i + 1}
                    </span>
                    <Link
                      href={`/explore?query=${encodeURIComponent(
                        `MATCH (p:Person {name:"${d.name}"})-[r:DIRECTED]->(m:Movie) RETURN p, r, m`
                      )}`}
                      className="flex-1 text-sm text-zinc-800 dark:text-zinc-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors truncate"
                    >
                      {d.name}
                    </Link>
                    <span className="text-xs text-zinc-400 shrink-0">
                      {d.movies} film{d.movies !== 1 ? "s" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        )}

        {/* Quick start queries */}
        <section>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-4">
            Jump-start queries
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              {
                title: "Actors & movies",
                desc: "Every actor linked to the films they appeared in",
                q: "MATCH (p:Person)-[r:ACTED_IN]->(m:Movie) RETURN p, r, m LIMIT 40",
              },
              {
                title: "Tom Hanks network",
                desc: "All movies Tom Hanks appeared in",
                q: 'MATCH (p:Person {name:"Tom Hanks"})-[r]->(m:Movie) RETURN p, r, m',
              },
              {
                title: "Wachowski films",
                desc: "Movies directed by the Wachowskis",
                q: 'MATCH (p:Person)-[r:DIRECTED]->(m:Movie) WHERE p.name CONTAINS "Wachowski" RETURN p, r, m',
              },
              {
                title: "Shortest path",
                desc: "Degrees of separation between Kevin Bacon and Tom Hanks",
                q: 'MATCH p=shortestPath((a:Person {name:"Kevin Bacon"})-[*]-(b:Person {name:"Tom Hanks"})) RETURN p',
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={`/explore?query=${encodeURIComponent(item.q)}`}
                className="flex flex-col gap-1 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-5 py-4 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors group"
              >
                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {item.title}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {item.desc}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
