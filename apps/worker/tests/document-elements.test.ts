import { describe, expect, it } from "vitest";
import { collectAnnotatableElementsFromHtml } from "../src/utils/document-elements";

describe("collectAnnotatableElementsFromHtml", () => {
  it("handles self-closing SVG elements", async () => {
    const html = `<div><svg><use href="#a"/><path d="M0 0"/></svg></div><img src="a.png">`;
    const elements = await collectAnnotatableElementsFromHtml(html);
    expect(elements).toEqual([
      expect.objectContaining({ tagName: "img", cssSelector: "body > img:nth-child(2)", src: "a.png" }),
    ]);
  });
});
