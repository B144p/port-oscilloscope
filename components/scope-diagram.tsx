import { useId } from "react";
import {
  CELL,
  TEXT_SIZE,
  TITLE_SIZE,
  boxRect,
  canvasSize,
  labelAnchor,
  refRect,
  textWidth,
  route,
  rowRect,
  wrap,
} from "@/lib/scope/layout";
import {
  parseScope,
  type ScopeDiagram,
  type ScopeEdge,
  type ScopeNode,
  type ScopeStack,
} from "@/lib/scope/parse";
import { cn } from "@/lib/utils";

/** Below this width a diagram stops shrinking and scrolls sideways. */
const MIN_RENDER_WIDTH = 720;
const LINE = { title: 16, text: 14 };

/**
 * A ```scope block from project markdown, drawn as an oscilloscope
 * screen: graticule grid, green traces, glowing "new" parts and a signal
 * dot running along each live edge. A parse error shows the line and the
 * source instead of the diagram.
 */
export function ScopeDiagramBlock({ source }: { source: string }) {
  const result = parseScope(source);
  if (!result.ok) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-lg border border-amber/70 bg-bg-panel p-3 text-[12px]"
      >
        <p className="uppercase tracking-[0.05em] text-amber">
          SCOPE PARSE ERROR // line {result.line}: {result.message}
        </p>
        <pre className="overflow-x-auto text-text-muted">{source}</pre>
      </div>
    );
  }
  return <ScopeDiagramView diagram={result.diagram} />;
}

function describe(diagram: ScopeDiagram): string {
  const titles = new Map(diagram.boxes.map((b) => [b.id, b.title]));
  const name = (ref: ScopeEdge["from"]) => {
    const box = diagram.boxes.find((b) => b.id === ref.id);
    if (ref.row !== undefined && box?.kind === "stack") {
      return `${box.title}: ${box.rows[ref.row].text}`;
    }
    return titles.get(ref.id) ?? ref.id;
  };
  const boxes = diagram.boxes
    .map((b) =>
      b.kind === "stack"
        ? `${b.title} (${b.rows.map((r) => r.text).join(", ")})`
        : b.subtitle
          ? `${b.title} (${b.subtitle})`
          : b.title,
    )
    .join("; ");
  const edges = diagram.edges
    .map((e) => `${name(e.from)} to ${name(e.to)}${e.label ? ` (${e.label})` : ""}`)
    .join("; ");
  return `Diagram. Parts: ${boxes}.${edges ? ` Links: ${edges}.` : ""}`;
}

function ScopeDiagramView({ diagram }: { diagram: ScopeDiagram }) {
  // useId can hold characters that break url(#…) references.
  const uid = `scope${useId().replace(/[^\w-]/g, "")}`;
  const { width, height } = canvasSize(diagram);
  const ids = {
    minor: `${uid}-minor`,
    major: `${uid}-major`,
    glow: `${uid}-glow`,
    arrow: `${uid}-arrow`,
    arrowNew: `${uid}-arrow-new`,
    arrowAsync: `${uid}-arrow-async`,
  };

  return (
    <div className="overflow-x-auto rounded-lg border border-green-dim/60 bg-bg-void">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={describe(diagram)}
        className="mx-auto block h-auto font-mono"
        style={{
          width: "100%",
          maxWidth: width,
          minWidth: Math.min(width, MIN_RENDER_WIDTH),
        }}
      >
        <defs>
          <pattern id={ids.minor} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <path d={`M${CELL} 0H0V${CELL}`} fill="none" className="stroke-green-dim" strokeOpacity={0.16} />
          </pattern>
          <pattern id={ids.major} width={CELL * 5} height={CELL * 5} patternUnits="userSpaceOnUse">
            <rect width={CELL * 5} height={CELL * 5} fill={`url(#${ids.minor})`} />
            <path d={`M${CELL * 5} 0H0V${CELL * 5}`} fill="none" className="stroke-green-dim" strokeOpacity={0.4} />
          </pattern>
          <filter id={ids.glow} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {(
            [
              [ids.arrow, "fill-green-mid"],
              [ids.arrowNew, "fill-green-bright"],
              [ids.arrowAsync, "fill-text-muted"],
            ] as const
          ).map(([id, fill]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0L10 5L0 10z" className={fill} />
            </marker>
          ))}
        </defs>

        <rect width={width} height={height} fill={`url(#${ids.major})`} />

        {diagram.labels.map((label, i) => (
          <text
            key={`label-${i}`}
            x={label.x * CELL + 4}
            y={label.y * CELL + CELL / 2 + 4}
            fontSize={TEXT_SIZE}
            className={cn(
              "uppercase tracking-[0.05em]",
              label.isNew ? "fill-green-bright" : "fill-text-muted",
            )}
          >
            {label.text}
          </text>
        ))}

        {diagram.boxes.map((box) =>
          box.kind === "stack" ? (
            <StackBox key={box.id} stack={box} glow={ids.glow} />
          ) : (
            <NodeBox key={box.id} node={box} glow={ids.glow} />
          ),
        )}

        {diagram.edges.map((edge, i) => (
          <EdgePath
            key={`edge-${i}`}
            edge={edge}
            diagram={diagram}
            index={i}
            ids={ids}
          />
        ))}
      </svg>
    </div>
  );
}

function NodeBox({ node, glow }: { node: ScopeNode; glow: string }) {
  const r = boxRect(node);
  const inner = r.w - 16;
  const title = wrap(node.title, inner, TITLE_SIZE, 2);
  const roomForText = Math.floor((r.h - 12 - title.length * LINE.title) / LINE.text);
  const subtitle = node.subtitle ? wrap(node.subtitle, inner, TEXT_SIZE, Math.max(1, roomForText)) : [];
  const blockHeight = title.length * LINE.title + subtitle.length * LINE.text;
  // First baseline, so the text block sits in the middle of the box.
  const top = r.y + (r.h - blockHeight) / 2 + 12;
  const cx = r.x + r.w / 2;

  return (
    <g>
      <rect
        x={r.x}
        y={r.y}
        width={r.w}
        height={r.h}
        rx={6}
        className={cn(
          node.isNew ? "fill-bg-raised stroke-green-bright" : "fill-bg-panel stroke-green-dim",
        )}
        strokeWidth={node.isNew ? 1.6 : 1.2}
        strokeDasharray={node.dashed ? "5 4" : undefined}
        filter={node.isNew ? `url(#${glow})` : undefined}
      />
      <text textAnchor="middle" fontSize={TITLE_SIZE} className="fill-green-bright font-medium">
        {title.map((line, i) => (
          <tspan key={i} x={cx} y={top + i * LINE.title}>
            {line}
          </tspan>
        ))}
      </text>
      {subtitle.length ? (
        <text
          textAnchor="middle"
          fontSize={TEXT_SIZE}
          className={node.isNew ? "fill-green-mid" : "fill-text-muted"}
        >
          {subtitle.map((line, i) => (
            <tspan key={i} x={cx} y={top + title.length * LINE.title + i * LINE.text}>
              {line}
            </tspan>
          ))}
        </text>
      ) : null}
    </g>
  );
}

function StackBox({ stack, glow }: { stack: ScopeStack; glow: string }) {
  const r = boxRect(stack);
  return (
    <g>
      <rect
        x={r.x}
        y={r.y}
        width={r.w}
        height={r.h}
        rx={6}
        className={stack.isNew ? "fill-bg-raised stroke-green-bright" : "fill-bg-panel stroke-green-dim"}
        strokeWidth={stack.isNew ? 1.6 : 1.2}
        filter={stack.isNew ? `url(#${glow})` : undefined}
      />
      <text
        x={r.x + 10}
        y={r.y + CELL / 2 + 2}
        fontSize={TITLE_SIZE}
        className="fill-green-bright font-medium"
      >
        {wrap(stack.title, r.w - 20, TITLE_SIZE, 1)[0]}
      </text>
      {stack.rows.map((row, i) => {
        const rr = rowRect(stack, i);
        return (
          <g key={i}>
            <rect
              x={rr.x}
              y={rr.y}
              width={rr.w}
              height={rr.h}
              rx={4}
              className={row.isNew ? "fill-bg-raised stroke-green-bright" : "fill-bg-void stroke-green-dim"}
              strokeWidth={row.isNew ? 1.4 : 1}
              filter={row.isNew ? `url(#${glow})` : undefined}
            />
            <text
              x={rr.x + 10}
              y={rr.y + rr.h / 2 + 4}
              fontSize={TEXT_SIZE}
              className={row.isNew ? "fill-green-bright" : "fill-green-mid"}
            >
              {wrap(row.text, rr.w - 20, TEXT_SIZE, 1)[0]}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function EdgePath({
  edge,
  diagram,
  index,
  ids,
}: {
  edge: ScopeEdge;
  diagram: ScopeDiagram;
  index: number;
  ids: { arrow: string; arrowNew: string; arrowAsync: string; glow: string };
}) {
  const path = route(refRect(diagram, edge.from), refRect(diagram, edge.to));
  const tone = edge.async
    ? { stroke: "stroke-text-muted", text: "fill-text-muted", arrow: ids.arrowAsync }
    : edge.isNew
      ? { stroke: "stroke-green-bright", text: "fill-green-bright", arrow: ids.arrowNew }
      : { stroke: "stroke-green-mid", text: "fill-green-mid", arrow: ids.arrow };
  const labelWidth = edge.label ? textWidth(edge.label, TEXT_SIZE) + 10 : 0;
  const at = labelAnchor(path, labelWidth);
  // A slow dot on long edges, a quick one on short ones, staggered so
  // the dots don't move in lockstep.
  const duration = Math.max(1.2, path.length / 90);

  return (
    <g>
      <path
        d={path.d}
        fill="none"
        className={tone.stroke}
        strokeWidth={edge.isNew ? 1.6 : 1.3}
        strokeOpacity={edge.async ? 0.8 : 1}
        strokeDasharray={edge.dashed ? "6 4" : undefined}
        markerEnd={`url(#${tone.arrow})`}
      />
      {edge.async ? null : (
        // Hidden under reduced motion: SMIL motion ignores CSS animation
        // settings, so the dot itself is removed.
        <circle r={2.6} className="fill-green-bright motion-reduce:hidden" filter={`url(#${ids.glow})`}>
          <animateMotion
            dur={`${duration.toFixed(2)}s`}
            begin={`${((index * 0.37) % 2).toFixed(2)}s`}
            repeatCount="indefinite"
            path={path.d}
          />
        </circle>
      )}
      {edge.label ? (
        <g>
          <rect
            x={at.x - labelWidth / 2}
            y={at.y - 9}
            width={labelWidth}
            height={16}
            rx={3}
            className="fill-bg-void"
            fillOpacity={at.onLine ? 0.9 : 0.6}
          />
          <text
            x={at.x}
            y={at.y + 3}
            textAnchor="middle"
            fontSize={TEXT_SIZE}
            className={tone.text}
          >
            {edge.label}
          </text>
        </g>
      ) : null}
    </g>
  );
}
