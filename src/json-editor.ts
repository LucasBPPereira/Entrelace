type Fold = {start: number; end: number; line: number; lastLine: number};
type Replacement = Fold & {visibleStart: number; visibleEnd: number};

function jsonFoldRanges(text: string) {
  const stack: { offset: number; line: number; token: string }[] = [];
  const ranges = [];
  const tokens = /"(?:\\[\s\S]|[^"\\\r\n])*"?|[{}\[\]]|\n/g;
  let line = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0];
    if (token === "\n") {
      line++;
    } else if (token === "{" || token === "[") {
      stack.push({ offset: match.index, line, token });
    } else if (token === "}" || token === "]") {
      const start = stack.pop();
      if (start && start.line < line && start.token === (token === "}" ? "{" : "[")) {
        ranges.push({ start: start.offset + 1, end: match.index, line: start.line, lastLine: line });
      }
    }
  }
  return ranges.sort((a, b) => a.start - b.start);
}

export function createJsonEditor(input: HTMLTextAreaElement, highlight: HTMLElement, gutter: HTMLElement, onChange: (text: string) => void) {
  const placeholder = " … ";
  const folded = new Set<number>();
  let text = "";
  let shown = "";
  let replacements: Replacement[] = [];

  function colorize(value: string) {
    const fragment = document.createDocumentFragment();
    const tokens = /"(?:\\[\s\S]|[^"\\\r\n])*"?(?=\s*:)|"(?:\\[\s\S]|[^"\\\r\n])*"?|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b|[{}\[\]]|…/g;
    let offset = 0;
    for (const match of value.matchAll(tokens)) {
      fragment.append(value.slice(offset, match.index));
      const token = match[0];
      const span = document.createElement("span");
      span.className = token.startsWith('"') ?
        (/^\s*:/.test(value.slice(match.index + token.length)) ? "code-key" : "code-string") :
        token === "…" ? "code-folded" : /^[-\d]/.test(token) ? "code-number" :
        token.length === 1 ? "code-bracket" : "code-literal";
      span.textContent = token;
      fragment.append(span);
      offset = match.index + token.length;
    }
    fragment.append(value.slice(offset), "\n");
    return fragment;
  }

  function syncScroll() {
    highlight.style.transform = `translate(${-input.scrollLeft}px, ${-input.scrollTop}px)`;
    gutter.style.transform = `translateY(${-input.scrollTop}px)`;
  }

  function render() {
    const ranges = jsonFoldRanges(text);
    const markers = new Map<number, Fold>();
    replacements = [];
    shown = "";
    let offset = 0;
    for (const range of ranges) {
      if (range.start < offset) continue;
      const closed = folded.has(range.start);
      if (!markers.has(range.line) || closed) markers.set(range.line, range);
      if (!closed) continue;
      shown += text.slice(offset, range.start);
      replacements.push({ ...range, visibleStart: shown.length, visibleEnd: shown.length + placeholder.length });
      shown += placeholder;
      offset = range.end;
    }
    shown += text.slice(offset);
    if (input.value !== shown) input.value = shown;
    highlight.replaceChildren(colorize(shown));

    const hiddenByLine = new Map(replacements.map(range => [range.line, range.lastLine - range.line]));
    const rows = document.createDocumentFragment();
    let sourceLine = 0;
    for (const _ of shown.split("\n")) {
      const row = document.createElement("div");
      row.className = "code-line";
      const range = markers.get(sourceLine);
      if (range) {
        const button = document.createElement("button");
        button.type = "button";
        const closed = folded.has(range.start);
        button.className = "code-fold";
        button.textContent = closed ? "▸" : "▾";
        button.setAttribute("aria-expanded", String(!closed));
        button.setAttribute("aria-label", `${closed ? "Expandir" : "Recolher"} bloco da linha ${sourceLine + 1}`);
        button.onclick = () => {
          if (closed) folded.delete(range.start);
          else folded.add(range.start);
          const scrollTop = input.scrollTop;
          render();
          input.scrollTop = scrollTop;
          syncScroll();
          gutter.querySelector<HTMLButtonElement>(`[data-start="${range.start}"]`)?.focus({ preventScroll: true });
        };
        button.dataset.start = String(range.start);
        row.append(button);
      }
      const number = document.createElement("span");
      number.textContent = String(sourceLine + 1);
      number.setAttribute("aria-hidden", "true");
      row.append(number);
      rows.append(row);
      sourceLine += 1 + (hiddenByLine.get(sourceLine) ?? 0);
    }
    gutter.replaceChildren(rows);
    syncScroll();
  }

  function originalOffset(position: number) {
    let delta = 0;
    for (const range of replacements) {
      if (position < range.visibleEnd) break;
      delta += range.end - range.start - placeholder.length;
    }
    return position + delta;
  }

  input.onscroll = syncScroll;
  input.oncopy = event => {
    if (!replacements.length || input.selectionStart === input.selectionEnd) return;
    event.clipboardData?.setData("text/plain", text.slice(originalOffset(input.selectionStart), originalOffset(input.selectionEnd)));
    event.preventDefault();
  };
  input.oninput = () => {
    const updated = input.value;
    let start = 0;
    while (start < shown.length && start < updated.length && shown[start] === updated[start]) start++;
    let end = shown.length;
    let newEnd = updated.length;
    while (end > start && newEnd > start && shown[end - 1] === updated[newEnd - 1]) {
      end--;
      newEnd--;
    }

    const partial = replacements.filter(range => start < range.visibleEnd && end > range.visibleStart &&
      (start > range.visibleStart || end < range.visibleEnd));
    if (partial.length) {
      for (const range of partial) folded.delete(range.start);
      render();
      input.setSelectionRange(start, start);
      return;
    }

    const first = originalOffset(start);
    const last = originalOffset(end);
    const insertion = updated.slice(start, newEnd);
    const delta = insertion.length - (last - first);
    const nextFolds = [...folded].filter(position => position < first || position > last)
      .map(position => position > last ? position + delta : position);
    folded.clear();
    for (const position of nextFolds) folded.add(position);
    text = text.slice(0, first) + insertion + text.slice(last);
    render();
    onChange(text);
  };

  return {
    get value() { return text; },
    set value(value: string) {
      text = value;
      folded.clear();
      render();
      input.scrollTo(0, 0);
      syncScroll();
    }
  };
}
