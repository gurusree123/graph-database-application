import { NextResponse } from "next/server";
import { runQuery } from "@/lib/neo4j";

export async function GET() {
  try {
    const [movies, people, rels] = await Promise.all([
      runQuery("MATCH (m:Movie) RETURN count(m) AS count"),
      runQuery("MATCH (p:Person) RETURN count(p) AS count"),
      runQuery("MATCH ()-[r]->() RETURN count(r) AS count"),
    ]);

    const topActors = await runQuery(
      "MATCH (p:Person)-[:ACTED_IN]->(m:Movie) RETURN p.name AS name, count(m) AS movies ORDER BY movies DESC LIMIT 5"
    );
    const topDirectors = await runQuery(
      "MATCH (p:Person)-[:DIRECTED]->(m:Movie) RETURN p.name AS name, count(m) AS movies ORDER BY movies DESC LIMIT 5"
    );

    return NextResponse.json({
      movies: (movies[0]?.count as number) ?? 0,
      people: (people[0]?.count as number) ?? 0,
      relationships: (rels[0]?.count as number) ?? 0,
      topActors,
      topDirectors,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
