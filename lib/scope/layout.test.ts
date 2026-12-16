import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { refRect, route, wrap } from "./layout";
import { parseScope } from "./parse";

describe("route", () => {
  it("draws a straight line between boxes that share a row", () => {
    const r = route({ x: 0, y: 0, w: 100, h: 50 }, { x: 200, y: 10, w: 100, h: 50 });
    assert.equal(r.d, "M100 30 L200 30");
    assert.deepEqual(r.mid, { x: 150, y: 30 });
  });

  it("bends at the halfway line when the boxes are offset", () => {
    const r = route({ x: 0, y: 0, w: 100, h: 40 }, { x: 200, y: 100, w: 100, h: 40 });
    assert.equal(r.d, "M100 20 L150 20 L150 120 L200 120");
    assert.equal(r.length, 200);
  });

  it("goes vertical when the vertical gap is the larger one", () => {
    const r = route({ x: 0, y: 0, w: 100, h: 40 }, { x: 0, y: 200, w: 100, h: 40 });
    assert.equal(r.d, "M50 40 L50 200");
  });

  it("points backwards to a box on the left", () => {
    const r = route({ x: 200, y: 0, w: 100, h: 40 }, { x: 0, y: 0, w: 100, h: 40 });
    assert.equal(r.d, "M200 20 L100 20");
  });
});

describe("wrap", () => {
  it("keeps short text on one line", () => {
    assert.deepEqual(wrap("Vector search", 200, 10, 2), ["Vector search"]);
  });

  it("breaks between words and ends with … when out of lines", () => {
    // 10px glyphs at 0.6 → 6px each, 60px → 10 chars per line.
    assert.deepEqual(wrap("one two three four five", 60, 10, 2), ["one two", "three fou…"]);
  });

  it("cuts a single word wider than the line", () => {
    assert.deepEqual(wrap("abcdefghijklmnop", 60, 10, 1), ["abcdefghi…"]);
  });
});

describe("closer-look layout", () => {
  it("resolves every edge end to a rectangle inside the canvas", () => {
    const result = parseScope(
      readFileSync(join(__dirname, "fixtures/closer-look.scope"), "utf8"),
    );
    assert.ok(result.ok);
    const { diagram } = result;
    for (const edge of diagram.edges) {
      for (const ref of [edge.from, edge.to]) {
        const r = refRect(diagram, ref);
        assert.ok(r.x >= 0 && r.y >= 0, `${ref.id} starts inside`);
        assert.ok(r.x + r.w <= diagram.cols * 40 && r.y + r.h <= diagram.rows * 40, `${ref.id} ends inside`);
      }
    }
  });
});
