import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import type { ParsedBlock, ParsedDocument } from "../../parsed-document.js";

type Element = DefaultTreeAdapterMap["element"];
type Node = DefaultTreeAdapterMap["childNode"];

/** A Word document has no pages in its markup, so all of its text sits on page 1. */
const SINGLE_PAGE = 1;
const HEADING_TAG_PATTERN = /^h([1-6])$/;
const BLOCK_CONTAINER_TAGS = new Set(["div", "body", "section", "article", "blockquote"]);
const LIST_TAGS = new Set(["ul", "ol"]);
const LIST_ITEM_PREFIX = "• ";

function isElement(node: Node): node is Element {
  return "tagName" in node;
}

function isList(node: Node): boolean {
  return isElement(node) && LIST_TAGS.has(node.tagName);
}

/** Tags whose boundary separates words: a soft line break, paragraph or list item. */
function isWordBoundary(tagName: string): boolean {
  return (
    tagName === "br" ||
    tagName === "p" ||
    tagName === "li" ||
    tagName === "div" ||
    HEADING_TAG_PATTERN.test(tagName)
  );
}

/** Text of a node; word boundaries become spaces so adjacent words are never glued together. */
function textOf(node: Node): string {
  if ("value" in node) return node.value;
  if (!("childNodes" in node)) return "";
  const inner = node.childNodes.map(textOf).join("");
  return isElement(node) && isWordBoundary(node.tagName) ? ` ${inner} ` : inner;
}

function normalizedText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function paragraphBlock(text: string): ParsedBlock {
  return {
    kind: "paragraph",
    text,
    pageStart: SINGLE_PAGE,
    pageEnd: SINGLE_PAGE,
    headingLevel: null,
    tableRows: null,
    spans: [],
  };
}

function headingBlock(text: string, level: number): ParsedBlock {
  return { ...paragraphBlock(text), kind: "heading", headingLevel: level };
}

function blockOrNone(text: string, toBlock: (text: string) => ParsedBlock): ParsedBlock[] {
  return text.length === 0 ? [] : [toBlock(text)];
}

function isCell(node: Node): node is Element {
  return isElement(node) && (node.tagName === "td" || node.tagName === "th");
}

function collectRows(node: Node): Element[] {
  if (!isElement(node)) return [];
  if (node.tagName === "tr") return [node];
  return node.childNodes.flatMap(collectRows);
}

function rowCellTexts(row: Element): string[] {
  return row.childNodes.filter(isCell).map((cell) => normalizedText(textOf(cell)));
}

/** A table whose cells are all empty carries no text, so it produces no block. */
function tableBlocks(table: Element): ParsedBlock[] {
  const rows = table.childNodes.flatMap(collectRows).map(rowCellTexts);
  if (!rows.some((row) => row.some((cell) => cell.length > 0))) return [];
  const text = rows.map((row) => row.join(" | ")).join("\n");
  return [{ ...paragraphBlock(text), kind: "table", tableRows: rows }];
}

/** A list item's own text is one bullet; nested lists are separate bullets, not merged into it. */
function listItemBlocks(item: Element): ParsedBlock[] {
  const ownText = normalizedText(
    item.childNodes
      .filter((node) => !isList(node))
      .map(textOf)
      .join(""),
  );
  const nested = item.childNodes.filter(isList).flatMap(blocksFromNode);
  return [
    ...blockOrNone(ownText, (text) => paragraphBlock(`${LIST_ITEM_PREFIX}${text}`)),
    ...nested,
  ];
}

/** Turns one HTML node into zero or more blocks, descending into containers. */
function blocksFromNode(node: Node): ParsedBlock[] {
  if (!isElement(node)) return [];
  const heading = HEADING_TAG_PATTERN.exec(node.tagName);
  if (heading) {
    const level = Number(heading[1]);
    return blockOrNone(normalizedText(textOf(node)), (text) => headingBlock(text, level));
  }
  if (node.tagName === "p") return blockOrNone(normalizedText(textOf(node)), paragraphBlock);
  if (node.tagName === "table") return tableBlocks(node);
  if (node.tagName === "li") return listItemBlocks(node);
  if (BLOCK_CONTAINER_TAGS.has(node.tagName) || LIST_TAGS.has(node.tagName)) {
    return node.childNodes.flatMap(blocksFromNode);
  }
  return [];
}

/** Reads the HTML that mammoth produced into the blocks the chunker consumes. */
export function parseDocxHtml(html: string): ParsedDocument {
  const fragment = parseFragment(html);
  return {
    pageCount: SINGLE_PAGE,
    blocks: fragment.childNodes.flatMap(blocksFromNode),
    scannedPageNumbers: [],
    hiddenTextRuns: [],
  };
}
