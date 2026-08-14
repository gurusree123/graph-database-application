# 🎬 Film Graph

Explore relationships between movies, directors, and actors as a live knowledge graph — powered by [Neo4j](https://neo4j.com) and [Next.js](https://nextjs.org).

![Stack](https://img.shields.io/badge/Next.js-16-black?style=flat-square) ![Stack](https://img.shields.io/badge/Neo4j-2026-008CC1?style=flat-square) ![Stack](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square) ![Stack](https://img.shields.io/badge/Tailwind-4-38BDF8?style=flat-square)

---

## Features

- **Force-directed graph visualiser** — nodes and edges rendered in SVG, physics simulation, draggable nodes, hover tooltips
- **Cypher query editor** — write any read query, run it with `⌘↵`
- **Graph ↔ Table toggle** — switch between the visual graph and a raw data table
- **Live homepage stats** — movie count, people count, relationship count fetched server-side from Neo4j
- **Saved queries sidebar** — one-click sample queries (actor networks, shortest paths, director filmographies)
- **Read-only API** — `POST /api/graph` runs Cypher and returns both row data and structured `{nodes, edges}`

---

## Getting Started

### 1. Prerequisites

- **Node.js** ≥ 18
- **Neo4j** running locally (or a remote instance)

Install Neo4j with Homebrew:

```bash
brew install neo4j
neo4j start
```

### 2. Configure environment

Copy the example env file and fill in your credentials:

```bash
cp .env.local.example .env.local
```

`.env.local`:

```env
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password_here
```

> **First run?** Neo4j requires a password change on first login. Connect at http://localhost:7474 (user: `neo4j`, pass: `neo4j`) and set a new password, then update `.env.local`.

### 3. Load sample data

Open the Neo4j Browser at http://localhost:7474 and run:

```cypher
:play movies
```

Click through and run the seeding statements, or use the Cypher statements in [`scripts/seed.cypher`](scripts/seed.cypher) if provided.

### 4. Install dependencies

```bash
npm install
```

### 5. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx              # Homepage — live stats + quick-start links
│   ├── explore/
│   │   └── page.tsx          # Full-screen Cypher explorer (graph + table)
│   └── api/
│       ├── graph/
│       │   └── route.ts      # POST /api/graph — run Cypher, returns rows + graph
│       └── stats/
│           └── route.ts      # GET /api/stats — movies/people/relationship counts
├── components/
│   └── ForceGraph.tsx        # SVG force-directed graph visualiser
└── lib/
    └── neo4j.ts              # Neo4j driver singleton + runQuery helper
```

---

## API

### `POST /api/graph`

Run a read-only Cypher query.

**Request body:**
```json
{ "cypher": "MATCH (m:Movie) RETURN m LIMIT 10" }
```

**Response:**
```json
{
  "rows": [ { "m": { "_type": "node", "labels": ["Movie"], "properties": { "title": "..." } } } ],
  "graph": {
    "nodes": [ { "id": "0", "label": "The Matrix", "group": "Movie", "properties": { ... } } ],
    "edges": [ { "id": "0-ACTED_IN-1", "source": "0", "target": "1", "type": "ACTED_IN" } ]
  }
}
```

Write operations (`CREATE`, `MERGE`, `DELETE`, `SET`, `REMOVE`, `DROP`, `CALL`) are blocked and return `403`.

### `GET /api/stats`

Returns aggregate counts and leaderboards.

```json
{
  "movies": 16,
  "people": 68,
  "relationships": 103,
  "topActors": [ { "name": "Tom Hanks", "movies": 6 } ],
  "topDirectors": [ { "name": "Lana Wachowski", "movies": 4 } ]
}
```

---

## Sample Cypher Queries

```cypher
-- All movies
MATCH (m:Movie) RETURN m.title AS title, m.released AS released ORDER BY m.released DESC

-- Actor network
MATCH (p:Person)-[r:ACTED_IN]->(m:Movie) RETURN p, r, m LIMIT 40

-- Tom Hanks co-actors
MATCH (p:Person {name:"Tom Hanks"})-[:ACTED_IN]->(m:Movie)<-[:ACTED_IN]-(co:Person)
RETURN co.name AS coActor, m.title AS movie

-- Shortest path between two people
MATCH p=shortestPath(
  (a:Person {name:"Kevin Bacon"})-[*]-(b:Person {name:"Tom Hanks"})
)
RETURN p
```

---

## Scripts

```bash
npm run dev       # Start development server (http://localhost:3000)
npm run build     # Production build
npm run start     # Start production server
npm run lint      # Run ESLint
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Database | Neo4j 2026 (Community) |
| Driver | neo4j-driver 6 |
| Styling | Tailwind CSS 4 |
| Language | TypeScript 5 |
| Graph render | Custom SVG force simulation (no external lib) |
