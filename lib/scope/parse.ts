/**
 * Parser for ```scope blocks in project markdown: small diagrams written
 * as one statement per line, laid out on a grid of cells.
 *
 *   grid 24x12                                   canvas in cells (optional)
 *   label "1 · Search" at 0,0 [new]              caption
 *   node ID "Title" ["Subtitle"] at X,Y [size WxH] [new] [dashed]
 *   stack ID "Title" at X,Y [width W] [new]      titled list box, then
 *   - Row text [new]                             one row per line
 *   edge FROM -> TO ["label"] [dashed] [async] [new]
 *
 * FROM/TO is a node or stack id, or `stackId.N` for row N (from 0).
 * `#` starts a comment. Pure: no React, no DOM, so it runs in tests.
 * The syntax is documented for content authors in port-server's
 * mcp/README.md; keep the two in step.
 */

export interface ScopeBox {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isNew: boolean;
  line: number;
}

export interface ScopeNode extends ScopeBox {
  kind: "node";
  subtitle?: string;
  dashed: boolean;
}

export interface ScopeStackRow {
  text: string;
  isNew: boolean;
}

/** A titled list box. Its title takes the first cell row, and each row
 *  one more, so `h` is always 1 + rows.length. */
export interface ScopeStack extends ScopeBox {
  kind: "stack";
  rows: ScopeStackRow[];
}

export interface ScopeLabel {
  text: string;
  x: number;
  y: number;
  isNew: boolean;
}

export interface ScopeRef {
  id: string;
  /** Row of a stack, from 0. Undefined = the whole box. */
  row?: number;
}

export interface ScopeEdge {
  from: ScopeRef;
  to: ScopeRef;
  label?: string;
  dashed: boolean;
  async: boolean;
  isNew: boolean;
  line: number;
}

export interface ScopeDiagram {
  cols: number;
  rows: number;
  boxes: (ScopeNode | ScopeStack)[];
  labels: ScopeLabel[];
  edges: ScopeEdge[];
}

export type ScopeParseResult =
  | { ok: true; diagram: ScopeDiagram }
  | { ok: false; line: number; message: string };

export const DEFAULT_NODE_SIZE = { w: 4, h: 2 } as const;
export const DEFAULT_STACK_WIDTH = 6;
/** Keeps a typo like `at 9999,0` from making a huge SVG. */
export const MAX_CELLS = 120;
export const MAX_ITEMS = 300;

class ScopeError extends Error {
  constructor(
    readonly line: number,
    message: string,
  ) {
    super(message);
  }
}

interface Token {
  value: string;
  quoted: boolean;
}

/** Splits a line into bare words and "quoted strings" (\" and \\ escape). */
function tokenize(text: string, line: number): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === " " || ch === "\t") {
      i++;
    } else if (ch === "#") {
      break;
    } else if (ch === '"') {
      let value = "";
      i++;
      for (;;) {
        if (i >= text.length) throw new ScopeError(line, "unclosed quote");
        const c = text[i];
        if (c === "\\" && i + 1 < text.length) {
          value += text[i + 1];
          i += 2;
        } else if (c === '"') {
          i++;
          break;
        } else {
          value += c;
          i++;
        }
      }
      tokens.push({ value, quoted: true });
    } else {
      let value = "";
      while (i < text.length && !" \t\"#".includes(text[i])) value += text[i++];
      tokens.push({ value, quoted: false });
    }
  }
  return tokens;
}

/** Reads tokens left to right, with clear errors for the author. */
class Cursor {
  private i = 0;
  constructor(
    private readonly tokens: Token[],
    readonly line: number,
  ) {}

  get done() {
    return this.i >= this.tokens.length;
  }

  peek(): Token | undefined {
    return this.tokens[this.i];
  }

  fail(message: string): never {
    throw new ScopeError(this.line, message);
  }

  word(what: string): string {
    const t = this.tokens[this.i++];
    if (!t || t.quoted) this.fail(`expected ${what}`);
    return t.value;
  }

  string(what: string): string {
    const t = this.tokens[this.i++];
    if (!t || !t.quoted) this.fail(`expected ${what} in "double quotes"`);
    return t.value;
  }

  optionalString(): string | undefined {
    const t = this.peek();
    if (t?.quoted) {
      this.i++;
      return t.value;
    }
    return undefined;
  }

  keyword(word: string) {
    const t = this.tokens[this.i++];
    if (!t || t.quoted || t.value !== word) this.fail(`expected "${word}"`);
  }

  /** "X,Y" or "WxH": two whole numbers joined by `sep`. */
  pair(sep: string, what: string, min: number): [number, number] {
    const raw = this.word(what);
    const parts = raw.split(sep);
    if (parts.length !== 2 || !parts.every((p) => /^\d+$/.test(p))) {
      this.fail(`expected ${what} like ${sep === "," ? "3,1" : "4x2"}, got "${raw}"`);
    }
    const [a, b] = parts.map(Number);
    if (a < min || b < min) this.fail(`${what} must be at least ${min}`);
    if (a > MAX_CELLS || b > MAX_CELLS) this.fail(`${what} must be at most ${MAX_CELLS}`);
    return [a, b];
  }

  int(what: string, min: number): number {
    const raw = this.word(what);
    if (!/^\d+$/.test(raw)) this.fail(`expected ${what} as a whole number, got "${raw}"`);
    const n = Number(raw);
    if (n < min || n > MAX_CELLS) this.fail(`${what} must be ${min} to ${MAX_CELLS}`);
    return n;
  }

  /** Trailing bare flags, in any order, each at most once. */
  flags<F extends string>(allowed: readonly F[]): Set<F> {
    const seen = new Set<F>();
    while (!this.done) {
      const t = this.tokens[this.i++];
      if (t.quoted || !allowed.includes(t.value as F)) {
        this.fail(
          `unexpected ${t.quoted ? `"${t.value}"` : `"${t.value}"`}; allowed here: ${allowed.join(", ")}`,
        );
      }
      seen.add(t.value as F);
    }
    return seen;
  }
}

const ID = /^[A-Za-z_][\w-]*$/;
const REF = /^([A-Za-z_][\w-]*)(?:\.(\d+))?$/;

export function parseScope(source: string): ScopeParseResult {
  try {
    return { ok: true, diagram: parse(source) };
  } catch (err) {
    if (err instanceof ScopeError) {
      return { ok: false, line: err.line, message: err.message };
    }
    throw err;
  }
}

function parse(source: string): ScopeDiagram {
  const boxes: (ScopeNode | ScopeStack)[] = [];
  const byId = new Map<string, ScopeNode | ScopeStack>();
  const labels: ScopeLabel[] = [];
  const edges: ScopeEdge[] = [];
  let grid: { cols: number; rows: number } | undefined;
  /** The stack that `- row` lines add to; any other statement ends it. */
  let openStack: ScopeStack | undefined;
  let items = 0;

  const addBox = (box: ScopeNode | ScopeStack, c: Cursor) => {
    if (!ID.test(box.id)) {
      c.fail(`"${box.id}" is not a valid id: use letters, digits, _ or -`);
    }
    const earlier = byId.get(box.id);
    if (earlier) c.fail(`id "${box.id}" is already used on line ${earlier.line}`);
    byId.set(box.id, box);
    boxes.push(box);
  };

  source.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    if (++items > MAX_ITEMS) throw new ScopeError(line, `more than ${MAX_ITEMS} statements`);

    // A stack row: everything after "- " is the text, except a final
    // bare `new`. A quoted text keeps a literal trailing "new".
    if (trimmed.startsWith("-")) {
      if (!openStack) {
        throw new ScopeError(line, '"- row" lines must follow a stack line');
      }
      let rest = trimmed.slice(1).trim();
      let isNew = false;
      if (/(^|\s)new$/.test(rest)) {
        isNew = true;
        rest = rest.replace(/\s*new$/, "");
      }
      if (rest.startsWith('"')) {
        const tokens = tokenize(rest, line);
        if (tokens.length !== 1 || !tokens[0].quoted) {
          throw new ScopeError(line, "a quoted row must be one string");
        }
        rest = tokens[0].value;
      }
      if (!rest) throw new ScopeError(line, "empty row");
      openStack.rows.push({ text: rest, isNew });
      openStack.h = 1 + openStack.rows.length;
      return;
    }

    const c = new Cursor(tokenize(trimmed, line), line);
    const statement = c.word("a statement");
    openStack = undefined;

    switch (statement) {
      case "grid": {
        if (grid) c.fail("grid is set twice");
        const [cols, rows] = c.pair("x", "grid size", 1);
        grid = { cols, rows };
        c.flags([]);
        break;
      }
      case "label": {
        const text = c.string("label text");
        c.keyword("at");
        const [x, y] = c.pair(",", "position", 0);
        const flags = c.flags(["new"] as const);
        labels.push({ text, x, y, isNew: flags.has("new") });
        break;
      }
      case "node": {
        const id = c.word("a node id");
        const title = c.string("node title");
        const subtitle = c.optionalString();
        c.keyword("at");
        const [x, y] = c.pair(",", "position", 0);
        let { w, h } = DEFAULT_NODE_SIZE as { w: number; h: number };
        if (c.peek()?.value === "size" && !c.peek()?.quoted) {
          c.keyword("size");
          [w, h] = c.pair("x", "size", 1);
        }
        const flags = c.flags(["new", "dashed"] as const);
        addBox(
          {
            kind: "node",
            id,
            title,
            subtitle,
            x,
            y,
            w,
            h,
            isNew: flags.has("new"),
            dashed: flags.has("dashed"),
            line,
          },
          c,
        );
        break;
      }
      case "stack": {
        const id = c.word("a stack id");
        const title = c.string("stack title");
        c.keyword("at");
        const [x, y] = c.pair(",", "position", 0);
        let w: number = DEFAULT_STACK_WIDTH;
        if (c.peek()?.value === "width" && !c.peek()?.quoted) {
          c.keyword("width");
          w = c.int("width", 1);
        }
        const flags = c.flags(["new"] as const);
        const stack: ScopeStack = {
          kind: "stack",
          id,
          title,
          x,
          y,
          w,
          h: 1,
          rows: [],
          isNew: flags.has("new"),
          line,
        };
        addBox(stack, c);
        openStack = stack;
        break;
      }
      case "edge": {
        const from = c.word("the edge's start id");
        const arrow = c.word('"->"');
        if (arrow !== "->") c.fail(`expected "->", got "${arrow}"`);
        const to = c.word("the edge's end id");
        const label = c.optionalString();
        const flags = c.flags(["dashed", "async", "new"] as const);
        edges.push({
          from: toRef(from, c),
          to: toRef(to, c),
          label,
          dashed: flags.has("dashed") || flags.has("async"),
          async: flags.has("async"),
          isNew: flags.has("new"),
          line,
        });
        break;
      }
      default:
        c.fail(`unknown statement "${statement}"; use grid, label, node, stack, edge or "- row"`);
    }
  });

  // References are checked after every box is known, so an edge may
  // name a box declared further down.
  for (const edge of edges) {
    for (const ref of [edge.from, edge.to]) {
      const box = byId.get(ref.id);
      if (!box) throw new ScopeError(edge.line, `no node or stack with id "${ref.id}"`);
      if (ref.row !== undefined) {
        if (box.kind !== "stack") {
          throw new ScopeError(edge.line, `"${ref.id}" is a node; only a stack has rows`);
        }
        if (ref.row >= box.rows.length) {
          throw new ScopeError(
            edge.line,
            `stack "${ref.id}" has ${box.rows.length} rows (0 to ${box.rows.length - 1}), not ${ref.row}`,
          );
        }
      }
    }
  }

  // The canvas fits everything; a smaller `grid` grows to fit.
  let cols = grid?.cols ?? 1;
  let rows = grid?.rows ?? 1;
  for (const box of boxes) {
    cols = Math.max(cols, box.x + box.w);
    rows = Math.max(rows, box.y + box.h);
  }
  for (const label of labels) {
    cols = Math.max(cols, label.x + 1);
    rows = Math.max(rows, label.y + 1);
  }
  if (cols > MAX_CELLS || rows > MAX_CELLS) {
    throw new ScopeError(1, `the diagram is larger than ${MAX_CELLS}x${MAX_CELLS} cells`);
  }
  if (!boxes.length && !labels.length) throw new ScopeError(1, "the diagram is empty");

  return { cols, rows, boxes, labels, edges };
}

function toRef(raw: string, c: Cursor): ScopeRef {
  const match = REF.exec(raw);
  if (!match) c.fail(`"${raw}" is not an id or stackId.row`);
  return match[2] === undefined ? { id: match[1] } : { id: match[1], row: Number(match[2]) };
}
