import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { parseScope, type ScopeDiagram, type ScopeStack } from "./parse";

function parsed(source: string): ScopeDiagram {
  const result = parseScope(source);
  if (!result.ok) assert.fail(`line ${result.line}: ${result.message}`);
  return result.diagram;
}

function failure(source: string) {
  const result = parseScope(source);
  assert.equal(result.ok, false, "expected a parse error");
  return result as { ok: false; line: number; message: string };
}

describe("parseScope", () => {
  it("reads nodes with defaults, subtitles, sizes and flags", () => {
    const d = parsed(`
      node a "A" at 0,0
      node b "B" "sub" at 5,1 size 3x2 new dashed
    `);
    assert.deepEqual(
      d.boxes.map((b) => [b.id, b.x, b.y, b.w, b.h, b.isNew]),
      [
        ["a", 0, 0, 4, 2, false],
        ["b", 5, 1, 3, 2, true],
      ],
    );
    const b = d.boxes[1];
    assert.equal(b.kind === "node" && b.subtitle, "sub");
    assert.equal(b.kind === "node" && b.dashed, true);
    assert.deepEqual([d.cols, d.rows], [8, 3]);
  });

  it("collects stack rows, with a trailing new and # kept as text", () => {
    const d = parsed(`
      stack p "Prompt" at 2,0 width 5
        - Persona
        - ## Earlier context new
        - "ends with new"
    `);
    const stack = d.boxes[0] as ScopeStack;
    assert.deepEqual(stack.rows, [
      { text: "Persona", isNew: false },
      { text: "## Earlier context", isNew: true },
      { text: "ends with new", isNew: false },
    ]);
    assert.equal(stack.h, 4);
  });

  it("reads edges to stack rows, labels, dashed and async", () => {
    const d = parsed(`
      node a "A" at 0,0
      stack p "P" at 6,0
      - one
      - two
      edge a -> p.1 "label" dashed new
      edge p -> a async
    `);
    assert.deepEqual(d.edges[0].to, { id: "p", row: 1 });
    assert.equal(d.edges[0].label, "label");
    assert.equal(d.edges[0].dashed, true);
    assert.equal(d.edges[1].async, true);
    assert.equal(d.edges[1].dashed, true, "async edges are dashed");
  });

  it("lets an edge name a box declared later, and grows a small grid", () => {
    const d = parsed(`
      grid 2x2
      edge a -> b
      node a "A" at 0,0
      node b "B" at 10,4
    `);
    assert.deepEqual([d.cols, d.rows], [14, 6]);
  });

  it("handles escaped quotes and comments", () => {
    const d = parsed(`node a "say \\"hi\\" # not a comment" at 0,0 # comment`);
    assert.equal(d.boxes[0].title, 'say "hi" # not a comment');
  });

  for (const [name, source, line, pattern] of [
    ["an unknown statement", `box a "A" at 0,0`, 1, /unknown statement "box"/],
    ["a duplicate id", `node a "A" at 0,0\nnode a "B" at 5,0`, 2, /already used on line 1/],
    ["a missing edge target", `node a "A" at 0,0\nedge a -> zz`, 2, /no node or stack with id "zz"/],
    ["a row past the end", `stack p "P" at 0,0\n- one\nnode a "A" at 8,0\nedge a -> p.3`, 4, /has 1 rows/],
    ["a row on a node", `node a "A" at 0,0\nnode b "B" at 5,0\nedge a -> b.0`, 3, /only a stack has rows/],
    ["an orphan row", `node a "A" at 0,0\n- row`, 2, /must follow a stack/],
    ["a bad position", `node a "A" at 1;2`, 1, /expected position like 3,1/],
    ["an unclosed quote", `node a "A at 0,0`, 1, /unclosed quote/],
    ["an unknown flag", `node a "A" at 0,0 bold`, 1, /allowed here: new, dashed/],
    ["a huge position", `node a "A" at 500,0`, 1, /at most 120/],
    ["an empty diagram", `# nothing`, 1, /empty/],
  ] as const) {
    it(`reports ${name} with its line`, () => {
      const error = failure(source);
      assert.equal(error.line, line);
      assert.match(error.message, pattern);
    });
  }

  it("parses the closer-look acceptance diagram", () => {
    const source = readFileSync(join(__dirname, "fixtures/closer-look.scope"), "utf8");
    const d = parsed(source);
    const ids = d.boxes.map((b) => b.id);
    for (const id of ["msg", "rw", "plan", "vs", "path", "map", "rules", "hist", "trim", "summary", "summarize", "prompt", "messages", "reply", "response"]) {
      assert.ok(ids.includes(id), `missing ${id}`);
    }
    assert.equal(d.labels.length, 3);
    assert.equal((d.boxes.find((b) => b.id === "prompt") as ScopeStack).rows.length, 5);
    assert.equal(d.edges.filter((e) => e.dashed && e.isNew).length, 3);
    assert.equal(d.edges.filter((e) => e.async).length, 1);
    assert.deepEqual([d.cols, d.rows], [27, 16]);
  });
});
