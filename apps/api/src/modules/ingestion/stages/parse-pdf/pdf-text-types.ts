/** One run of text on a page, in page units with the origin at the top-left corner. */
export interface PositionedTextItem {
  text: string;
  x: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface PdfPageText {
  pageNumber: number;
  width: number;
  height: number;
  items: PositionedTextItem[];
  /** True when the page draws a picture: with little text, that is what a scanned page looks like. */
  paintsImages: boolean;
}

/** Text items on one line separated by a wide gap: a table cell or a column of text. */
export interface LineSegment {
  text: string;
  x: number;
  right: number;
  fontSize: number;
}

export interface TextLine {
  pageNumber: number;
  text: string;
  x: number;
  right: number;
  top: number;
  bottom: number;
  fontSize: number;
  segments: LineSegment[];
}

export interface PdfPageLines {
  pageNumber: number;
  width: number;
  height: number;
  lines: TextLine[];
  paintsImages: boolean;
}
