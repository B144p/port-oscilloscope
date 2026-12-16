import Markdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ScopeDiagramBlock } from "@/components/scope-diagram";

type Tag = keyof React.JSX.IntrinsicElements;

/** A markdown element with fixed classes. react-markdown also passes the
 *  hast `node`, which must not reach the DOM. */
function styled(tag: Tag, className: string, extra?: Record<string, unknown>) {
  const Element = tag as React.ElementType;
  function Styled(props: object) {
    const rest: Record<string, unknown> = { ...props };
    delete rest.node;
    return <Element {...rest} {...extra} className={className} />;
  }
  Styled.displayName = `Markdown.${tag}`;
  return Styled;
}

/** hast types, taken from react-markdown so no extra package is needed. */
type Element = NonNullable<ExtraProps["node"]>;
type ElementContent = Element["children"][number];

/** The text of a `pre > code.language-scope` element, else undefined. */
function scopeSource(pre: Element | undefined): string | undefined {
  const code = pre?.children.find(
    (child): child is Element => child.type === "element" && child.tagName === "code",
  );
  const classes = code?.properties.className;
  if (!code || !Array.isArray(classes) || !classes.includes("language-scope")) {
    return undefined;
  }
  const text = (nodes: ElementContent[]): string =>
    nodes
      .map((n) => (n.type === "text" ? n.value : n.type === "element" ? text(n.children) : ""))
      .join("");
  return text(code.children);
}

const components: Components = {
  // Section titles are h3 (MARKDOWNn), so markdown headings start at h4.
  h1: styled("h4", "text-lg font-medium text-green-bright"),
  h2: styled("h5", "text-base font-medium text-green-bright"),
  h3: styled(
    "h6",
    "text-[13px] font-medium uppercase tracking-[0.05em] text-green-bright",
  ),
  h4: styled("h6", "text-[13px] font-medium text-green-bright"),
  p: styled("p", "max-w-[70ch]"),
  a: styled(
    "a",
    "text-green-bright underline decoration-green-dim underline-offset-2 hover:decoration-green-bright",
    { target: "_blank", rel: "noopener noreferrer" },
  ),
  ul: styled("ul", "flex max-w-[70ch] list-['›_'] flex-col gap-1 pl-4"),
  ol: styled("ol", "flex max-w-[70ch] list-decimal flex-col gap-1 pl-5"),
  blockquote: styled(
    "blockquote",
    "max-w-[70ch] border-l-2 border-green-dim pl-3 text-text-muted",
  ),
  hr: styled("hr", "border-green-dim/60"),
  // Tables can be wider than a phone: they scroll inside their own box.
  table: function Table(props) {
    const rest: Record<string, unknown> = { ...props };
    delete rest.node;
    return (
      <div className="overflow-x-auto rounded-lg border border-green-dim/60">
        <table
          {...rest}
          className="w-full border-collapse text-left tabular-nums"
        />
      </div>
    );
  },
  th: styled(
    "th",
    "border-b border-green-dim/60 px-3 py-1.5 text-[11px] font-normal uppercase tracking-[0.05em] text-text-muted",
  ),
  td: styled("td", "border-b border-green-dim/30 px-3 py-1.5 align-top"),
  // A ```scope fence is a diagram, not code. Anything else stays a
  // scrolling code box.
  pre: function Pre(props) {
    const { node, children } = props;
    const source = scopeSource(node);
    if (source !== undefined) return <ScopeDiagramBlock source={source} />;
    return (
      <pre className="overflow-x-auto rounded-lg border border-green-dim/60 bg-bg-panel p-3 text-[12px] leading-5">
        {children}
      </pre>
    );
  },
  code: function Code(props) {
    const { className, children } = props;
    // Fenced blocks carry a language-* class; inline code has none.
    return className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded bg-bg-raised px-1 py-px text-[12px] text-green-bright">
        {children}
      </code>
    );
  },
  img: function Img(props) {
    const { src, alt, title } = props;
    if (typeof src !== "string" || !src) return null;
    return (
      // eslint-disable-next-line @next/next/no-img-element -- any host, set by content
      <img
        src={src}
        alt={alt ?? ""}
        title={title}
        loading="lazy"
        className="max-w-full rounded-lg border border-green-dim/60"
      />
    );
  },
};

/**
 * One MARKDOWN entry of a project, in the readout's type scale.
 *
 * Raw HTML is never rendered: react-markdown turns it into plain text
 * unless rehype-raw is added, which this app must not do. Its default
 * URL transform also drops javascript: links.
 */
export function ProjectMarkdown({ source }: { source: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 text-[13px] leading-[1.6] text-green-mid">
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </Markdown>
    </div>
  );
}

/** Every entry under the readout, titled MARKDOWN1, MARKDOWN2, … */
export function ProjectMarkdownSections({ entries }: { entries: string[] }) {
  if (!entries.length) return null;
  return (
    <div className="mt-6 flex flex-col gap-6">
      {entries.map((source, index) => (
        <section
          // Entries have no id and are replaced as a whole list, so the
          // position is the identity.
          key={index}
          aria-labelledby={`markdown-${index + 1}`}
          className="flex min-w-0 flex-col gap-2 border-t border-green-dim/40 pt-4"
        >
          <h3
            id={`markdown-${index + 1}`}
            className="text-[11px] uppercase tracking-[0.05em] text-text-muted"
          >
            MARKDOWN{index + 1}
          </h3>
          <ProjectMarkdown source={source} />
        </section>
      ))}
    </div>
  );
}
