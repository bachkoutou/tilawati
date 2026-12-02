/**
 * The Arabic string literals of a TypeScript source, comments left out, each with whether it sits directly in a
 * t(…) call's arguments. A small scanner: strings ('…', "…", `…` with ${…}), comments, and parentheses.
 */
export interface Literal { text: string; line: number; inT: boolean }

const ARABIC = /[؀-ۿ]/;

export function arabicLiterals(src: string): Literal[] {
  const out: Literal[] = [];
  const parens: boolean[] = []; // for each open "(", whether it opens a t( call
  const templ: number[] = []; // parens depth where each ${ opened
  let i = 0, line = 1;
  const inT = () => parens.length > 0 && parens[parens.length - 1];
  const readString = (q: string) => {
    const start = i, l = line;
    i++;
    let text = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") { text += src[i + 1]; i += 2; continue; }
      if (src[i] === "\n") line++;
      if (q === "`" && src[i] === "$" && src[i + 1] === "{") {
        // the template's text so far counts; the expression is scanned as code
        if (ARABIC.test(text)) out.push({ text, line: l, inT: inT() });
        text = "";
        i += 2;
        templ.push(parens.length);
        scan(() => src[i] === "}" && templ[templ.length - 1] === parens.length);
        templ.pop();
        i++;
        continue;
      }
      text += src[i++];
    }
    i++;
    if (ARABIC.test(text)) out.push({ text, line: l, inT: inT() });
    void start;
  };
  const scan = (stop: () => boolean) => {
    while (i < src.length && !stop()) {
      const c = src[i];
      if (c === "\n") { line++; i++; }
      else if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; }
      else if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); line += src.slice(i, e).split("\n").length - 1; i = e + 2; }
      else if (c === '"' || c === "'" || c === "`") readString(c);
      else if (c === "(") { parens.push(/(^|[^\w$.])t\s*$/.test(src.slice(Math.max(0, i - 3), i))); i++; }
      else if (c === ")") { parens.pop(); i++; }
      else i++;
    }
  };
  scan(() => false);
  return out;
}
