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

export interface TCall { line: number; args: string[]; empty: boolean; arabicOutside: boolean }

/**
 * Each t(…) call's arguments, as written. `empty`: the English or French is an empty literal. `arabicOutside`: Arabic
 * in the English or French, besides the app's name «تلاوتي» (which those texts write in Arabic on purpose).
 */
export function tCalls(src: string): TCall[] {
  const out: TCall[] = [];
  let i = 0, line = 1;
  // Code up to `close` at this depth (left on it): t( calls are found here, also inside template expressions.
  const code = (close: string | null) => {
    while (i < src.length && src[i] !== close) {
      const c = src[i];
      if (c === "\n") { line++; i++; continue; }
      if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i) + 2; continue; }
      if (c === '"' || c === "'" || c === "`") { string(c); i++; continue; }
      if (c === "t" && src[i + 1] === "(" && !/[\w$.]/.test(src[i - 1] ?? "")) { call(); i++; continue; }
      if (c === "(") { i++; code(")"); i++; continue; }
      if (c === "[") { i++; code("]"); i++; continue; }
      if (c === "{") { i++; code("}"); i++; continue; }
      i++;
    }
  };
  const string = (q: string) => {
    i++;
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") i++;
      else if (src[i] === "\n") line++;
      else if (q === "`" && src[i] === "$" && src[i + 1] === "{") { i += 2; code("}"); }
      i++;
    }
  };
  // A t( call: its arguments split at the top-level commas (strings and brackets skipped whole), left on ")".
  const call = () => {
    const l = line;
    i += 2;
    const args: string[] = [];
    let start = i;
    while (i < src.length && src[i] !== ")") {
      const d = src[i];
      if (d === ",") { args.push(src.slice(start, i).trim()); start = ++i; continue; }
      if (d === "\n") { line++; i++; continue; }
      if (d === '"' || d === "'" || d === "`") { string(d); i++; continue; }
      if (d === "(") { i++; code(")"); i++; continue; }
      if (d === "[") { i++; code("]"); i++; continue; }
      if (d === "{") { i++; code("}"); i++; continue; }
      i++;
    }
    const last = src.slice(start, i).trim();
    if (last) args.push(last);
    const outer = [args[0] ?? "", args[2] ?? ""];
    out.push({
      line: l,
      args,
      empty: outer.some((a) => /^(""|''|``)$/.test(a)),
      arabicOutside: outer.some((a) => ARABIC.test(a.replaceAll("تلاوتي", ""))),
    });
  };
  code(null);
  return out;
}
