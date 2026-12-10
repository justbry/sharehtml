import { diffText, mapRangeThroughDiff, MAX_EDIT_DISTANCE, type TextDiffOp } from "../src/utils/text-diff.js";

function applyDiff(operations: TextDiffOp[]): { oldText: string; newText: string } {
  let oldText = "";
  let newText = "";
  for (const operation of operations) {
    if (operation.type !== "insert") oldText += operation.text;
    if (operation.type !== "delete") newText += operation.text;
  }
  return { oldText, newText };
}

function prose(length: number, seed: number): string {
  const words = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa"];
  let state = seed;
  let text = "";
  while (text.length < length) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    text += `${words[state % words.length]} `;
  }
  return text;
}

describe("diffText", () => {
  it("finds a minimal diff for small edits", () => {
    const operations = diffText("the quick brown fox", "the quick red fox");
    expect(applyDiff(operations)).toEqual({ oldText: "the quick brown fox", newText: "the quick red fox" });
    const edited = operations.filter((op) => op.type !== "equal").reduce((sum, op) => sum + op.text.length, 0);
    expect(edited).toBeLessThanOrEqual(8);
    expect(mapRangeThroughDiff({ start: 16, end: 19 }, operations)).toEqual({ start: 14, end: 17 });
  });

  it("still diffs exactly at the edit-distance limit", () => {
    const oldText = `start ${"x".repeat(MAX_EDIT_DISTANCE)} end`;
    const newText = "start  end";
    const operations = diffText(oldText, newText);
    expect(applyDiff(operations)).toEqual({ oldText, newText });
  });

  it("falls back to one replacement for a large rewrite, keeping prefix and suffix", () => {
    const oldText = `Intro stays. ${prose(30_000, 1)} Outro stays.`;
    const newText = `Intro stays. ${prose(40_000, 2)} Outro stays.`;

    const operations = diffText(oldText, newText);

    expect(applyDiff(operations)).toEqual({ oldText, newText });
    expect(operations.length).toBeLessThanOrEqual(4);
    expect(mapRangeThroughDiff({ start: 0, end: 5 }, operations)).toEqual({ start: 0, end: 5 });
    const outro = oldText.lastIndexOf("Outro");
    const mapped = mapRangeThroughDiff({ start: outro, end: outro + 5 }, operations);
    expect(mapped && newText.slice(mapped.start, mapped.end)).toBe("Outro");
  });
});
