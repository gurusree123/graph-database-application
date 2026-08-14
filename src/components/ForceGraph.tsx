"use client";

import { useEffect, useRef, useState, useCallback } from "react";

export type GraphNode = {
  id: string;
  label: string;
  group: string; // "Movie" | "Person" | etc.
  properties: Record<string, unknown>;
};

export type GraphEdge = {
  id: string;
  source: string;
  target: string;
  type: string;
};

export type GraphData = {
  nodes: GraphNode[];
  edges: GraphEdge[];
};

type SimNode = GraphNode & {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx?: number;
  fy?: number;
};

const GROUP_COLORS: Record<string, string> = {
  Movie: "#3b82f6",
  Person: "#10b981",
  Genre: "#f59e0b",
  default: "#8b5cf6",
};

function groupColor(group: string) {
  return GROUP_COLORS[group] ?? GROUP_COLORS.default;
}

function truncate(s: string, n = 18) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// Very lightweight spring simulation — no dependencies
function useSimulation(data: GraphData, width: number, height: number) {
  const [nodes, setNodes] = useState<SimNode[]>([]);
  const frameRef = useRef<number | null>(null);
  const nodesRef = useRef<SimNode[]>([]);

  useEffect(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);

    const cx = width / 2;
    const cy = height / 2;
    const angle = (2 * Math.PI) / Math.max(data.nodes.length, 1);

    nodesRef.current = data.nodes.map((n, i) => ({
      ...n,
      x: cx + Math.cos(i * angle) * 180,
      y: cy + Math.sin(i * angle) * 180,
      vx: 0,
      vy: 0,
    }));

    const edgeMap = new Map<string, string[]>();
    for (const e of data.edges) {
      if (!edgeMap.has(e.source)) edgeMap.set(e.source, []);
      if (!edgeMap.has(e.target)) edgeMap.set(e.target, []);
      edgeMap.get(e.source)!.push(e.target);
      edgeMap.get(e.target)!.push(e.source);
    }

    let alpha = 1;

    function tick() {
      const ns = nodesRef.current;
      const repulsion = 1800;
      const spring = 0.04;
      const restLen = 120;
      const gravity = 0.008;
      const damping = 0.7;

      // Repulsion between all pairs
      for (let i = 0; i < ns.length; i++) {
        for (let j = i + 1; j < ns.length; j++) {
          const dx = ns[j].x - ns[i].x;
          const dy = ns[j].y - ns[i].y;
          const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const force = (repulsion / (dist * dist)) * alpha;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          ns[i].vx -= fx;
          ns[i].vy -= fy;
          ns[j].vx += fx;
          ns[j].vy += fy;
        }
      }

      // Spring forces along edges
      for (const e of data.edges) {
        const src = ns.find((n) => n.id === e.source);
        const tgt = ns.find((n) => n.id === e.target);
        if (!src || !tgt) continue;
        const dx = tgt.x - src.x;
        const dy = tgt.y - src.y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
        const delta = (dist - restLen) * spring * alpha;
        const fx = (dx / dist) * delta;
        const fy = (dy / dist) * delta;
        if (!src.fx) { src.vx += fx; src.vy += fy; }
        if (!tgt.fx) { tgt.vx -= fx; tgt.vy -= fy; }
      }

      // Gravity toward centre
      for (const n of ns) {
        if (n.fx !== undefined) continue;
        n.vx += (cx - n.x) * gravity * alpha;
        n.vy += (cy - n.y) * gravity * alpha;
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
        // Clamp to canvas
        n.x = Math.max(40, Math.min(width - 40, n.x));
        n.y = Math.max(40, Math.min(height - 40, n.y));
      }

      alpha *= 0.992;
      setNodes([...ns]);
      if (alpha > 0.01) {
        frameRef.current = requestAnimationFrame(tick);
      }
    }

    frameRef.current = requestAnimationFrame(tick);
    return () => { if (frameRef.current !== null) cancelAnimationFrame(frameRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, width, height]);

  const pin = useCallback((id: string, x: number, y: number) => {
    const n = nodesRef.current.find((n) => n.id === id);
    if (n) { n.fx = x; n.fy = y; n.x = x; n.y = y; }
  }, []);

  const unpin = useCallback((id: string) => {
    const n = nodesRef.current.find((n) => n.id === id);
    if (n) { delete n.fx; delete n.fy; }
  }, []);

  const nudge = useCallback((id: string, x: number, y: number) => {
    const n = nodesRef.current.find((n) => n.id === id);
    if (n) { n.fx = x; n.fy = y; n.x = x; n.y = y; setNodes([...nodesRef.current]); }
  }, []);

  return { nodes, pin, unpin, nudge };
}

export default function ForceGraph({ data }: { data: GraphData }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [tooltip, setTooltip] = useState<{ node: SimNode; x: number; y: number } | null>(null);
  const dragging = useRef<string | null>(null);

  useEffect(() => {
    const obs = new ResizeObserver((entries) => {
      const e = entries[0];
      setSize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    if (containerRef.current) obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  const { nodes, pin, unpin, nudge } = useSimulation(data, size.w, size.h);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  function svgPoint(e: React.MouseEvent<SVGSVGElement>): { x: number; y: number } {
    const svg = e.currentTarget;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM()!.inverse());
  }

  function onMouseDown(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    dragging.current = id;
    const pt = svgPoint(e as unknown as React.MouseEvent<SVGSVGElement>);
    pin(id, pt.x, pt.y);
  }

  function onSvgMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    if (!dragging.current) return;
    const pt = svgPoint(e);
    nudge(dragging.current, pt.x, pt.y);
  }

  function onSvgMouseUp() {
    if (dragging.current) {
      unpin(dragging.current);
      dragging.current = null;
    }
  }

  if (data.nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-400 text-sm">
        No graph nodes in this result
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full select-none">
      {/* Legend */}
      <div className="absolute top-3 left-3 flex flex-col gap-1 z-10">
        {Object.entries(GROUP_COLORS)
          .filter(([k]) => k !== "default")
          .map(([group, color]) => (
            <div key={group} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: color }} />
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{group}</span>
            </div>
          ))}
      </div>

      <svg
        width={size.w}
        height={size.h}
        onMouseMove={onSvgMouseMove}
        onMouseUp={onSvgMouseUp}
        onMouseLeave={onSvgMouseUp}
        className="cursor-default"
      >
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="18" refY="3" orient="auto">
            <path d="M0,0 L0,6 L8,3 z" fill="#94a3b8" />
          </marker>
        </defs>

        {/* Edges */}
        {data.edges.map((e) => {
          const src = nodeMap.get(e.source);
          const tgt = nodeMap.get(e.target);
          if (!src || !tgt) return null;
          const mx = (src.x + tgt.x) / 2;
          const my = (src.y + tgt.y) / 2;
          return (
            <g key={e.id}>
              <line
                x1={src.x} y1={src.y} x2={tgt.x} y2={tgt.y}
                stroke="#cbd5e1" strokeWidth={1.5}
                markerEnd="url(#arrow)"
              />
              <text x={mx} y={my - 4} textAnchor="middle" fontSize={9} fill="#94a3b8" className="pointer-events-none">
                {e.type}
              </text>
            </g>
          );
        })}

        {/* Nodes */}
        {nodes.map((n) => {
          const color = groupColor(n.group);
          const r = n.group === "Movie" ? 20 : 16;
          return (
            <g
              key={n.id}
              transform={`translate(${n.x},${n.y})`}
              style={{ cursor: "grab" }}
              onMouseDown={(e) => onMouseDown(e, n.id)}
              onMouseEnter={(e) => {
                const rect = containerRef.current!.getBoundingClientRect();
                setTooltip({ node: n, x: e.clientX - rect.left, y: e.clientY - rect.top });
              }}
              onMouseLeave={() => setTooltip(null)}
            >
              <circle r={r} fill={color} fillOpacity={0.15} stroke={color} strokeWidth={2} />
              <text textAnchor="middle" dy="0.35em" fontSize={10} fill={color} fontWeight={600} className="pointer-events-none">
                {truncate(n.label, n.group === "Movie" ? 14 : 12)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="absolute z-20 pointer-events-none bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg px-3 py-2 text-xs max-w-xs"
          style={{ left: tooltip.x + 12, top: tooltip.y - 8 }}
        >
          <p className="font-semibold text-zinc-800 dark:text-zinc-100 mb-1">
            {tooltip.node.group}: {tooltip.node.label}
          </p>
          {Object.entries(tooltip.node.properties)
            .filter(([, v]) => v !== null && v !== undefined)
            .map(([k, v]) => (
              <p key={k} className="text-zinc-500 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">{k}:</span>{" "}
                {Array.isArray(v) ? v.join(", ") : String(v)}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}
