import { useLayoutEffect, useRef, useState } from "react";
import { fieldTypeLabels, type Data, type Model, type Result, type Position } from "./model";
import { routeLink, type Box } from "./routing";

type Props = {
  preview?: boolean;
  model: Model;
  data: Data;
  last?: Result;
  animate: boolean;
  selected: string;
  onSelect: (name: string) => void;
  onMove?: (name: string, position: Position) => void;
  onReset?: () => void;
};
type Card = { node: HTMLButtonElement; ports: Map<string, HTMLElement>; tier: number };

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text: string | undefined, className: string) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  element.className = className;
  return element;
}

export function Diagram(props: Props) {
  const board = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const focusedCard = useRef<number>(-1);
  const previousCount = useRef(props.model.entities.length);
  const [zoom, setZoom] = useState(100);
  const scale = zoom / 100;
  const { model, data, last, animate, selected, onSelect, onMove, preview } = props;
  useLayoutEffect(() => {
    const container = board.current!;
    drawDiagram(container, {model, data, last, animate, selected, onSelect, onMove, preview});
    const cards = Array.from(container.querySelectorAll("button"));
    const added = previousCount.current + 1 === cards.length;
    previousCount.current = cards.length;
    if (preview && added && onMove) {
      const last = model.entities.at(-1)!;
      if (!last.position) {
        const position = findVisiblePosition(viewport.current!, cards, scale);
        onMove(last.name, position);
        requestAnimationFrame(() => {
          container.lastElementChild?.scrollIntoView({block: "nearest", inline: "nearest"});
        });
      }
    }
    cards[focusedCard.current]?.focus({ preventScroll: true });
    return () => {
      focusedCard.current = cards.findIndex(card => card === document.activeElement);
      container.replaceChildren();
    };
  }, [model, data, last, animate, selected, onSelect, onMove, preview, scale]);

  function changeZoom(next: number) {
    const view = viewport.current!;
    const centerX = (view.scrollLeft + view.clientWidth / 2) / scale;
    const centerY = (view.scrollTop + view.clientHeight / 2) / scale;
    setZoom(next);
    requestAnimationFrame(() => {
      view.scrollLeft = centerX * next / 100 - view.clientWidth / 2;
      view.scrollTop = centerY * next / 100 - view.clientHeight / 2;
    });
  }

  function pan(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest(".node")) return;
    const viewport = event.currentTarget;
    const startX = event.clientX + viewport.scrollLeft;
    const startY = event.clientY + viewport.scrollTop;
    const pointer = event.pointerId;
    viewport.setPointerCapture(pointer);
    viewport.classList.add("panning");
    const move = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      viewport.scrollLeft = startX - event.clientX;
      viewport.scrollTop = startY - event.clientY;
    };
    viewport.addEventListener("pointermove", move);
    viewport.addEventListener("lostpointercapture", () => {
      viewport.removeEventListener("pointermove", move);
      viewport.classList.remove("panning");
    }, { once: true });
  }

  if (preview) return <>
    <div className="viewport preview" ref={viewport} onPointerDown={pan}>
      <div id="diagram" ref={board} style={{zoom: scale}} />
    </div>
    <div className="zoom-controls" role="group" aria-label="Zoom da prévia">
      <button type="button" aria-label="Diminuir zoom" disabled={zoom <= 25} onClick={() => changeZoom(zoom - 25)}>−</button>
      <button type="button" title="Restaurar zoom" onClick={() => changeZoom(100)}>{zoom}%</button>
      <button type="button" aria-label="Aumentar zoom" disabled={zoom >= 200} onClick={() => changeZoom(zoom + 25)}>+</button>
    </div>
  </>;

  return <section className="panel">
    <div className="panel-head">
      <div><h2>Diagrama de entidades</h2><p>Arraste as entidades para reorganizar. Arraste o fundo para navegar.</p></div>
      <button id="reset-layout" type="button" onClick={() => {
        viewport.current?.scrollTo(0, 0);
        props.onReset?.();
      }}>Reorganizar</button>
    </div>
    <div className="viewport" ref={viewport} onPointerDown={pan}><div id="diagram" ref={board} /></div>
    <div className="legend">
      <span id="count">{model.entities.length} entidades</span>
      <span>PK · Chave primária</span><span>FK · Chave estrangeira</span><span>1:N · Um para muitos</span>
    </div>
  </section>;
}

function findVisiblePosition(view: HTMLElement, cards: HTMLButtonElement[], scale: number) {
  const added = cards.at(-1)!;
  const occupied = cards.slice(0, -1);
  const left = view.scrollLeft / scale;
  const top = view.scrollTop / scale;
  const right = left + view.clientWidth / scale;
  const bottom = top + (view.clientHeight - 56) / scale;
  const gap = 32;
  const xs = [left + gap, ...occupied.map(card => card.offsetLeft + card.offsetWidth + gap)];
  const ys = [top + gap, ...occupied.map(card => card.offsetTop + card.offsetHeight + gap)];
  let nearest = {x: gap, y: Math.ceil(Math.max(...ys))};
  let distance = Infinity;
  for (const y of ys.sort((a, b) => a - b)) {
    for (const x of xs) {
      const free = occupied.every(card =>
        x >= card.offsetLeft + card.offsetWidth + gap || x + added.offsetWidth + gap <= card.offsetLeft ||
        y >= card.offsetTop + card.offsetHeight + gap || y + added.offsetHeight + gap <= card.offsetTop);
      if (!free) continue;
      const offset = Math.max(left - x, x + added.offsetWidth - right, 0)
        + Math.max(top - y, y + added.offsetHeight - bottom, 0);
      if (offset < distance) {
        nearest = {x: Math.round(x), y: Math.round(y)};
        distance = offset;
        if (!offset) return nearest;
      }
    }
  }
  return nearest;
}

function drawDiagram(board: HTMLElement, {model, data, last, animate, selected, onSelect, onMove, preview}: Omit<Props, "onReset">) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = "links";
  svg.setAttribute("aria-hidden", "true");
  board.append(svg);
  const columns = Math.min(preview ? 2 : 3, model.entities.length);
  const layout = model.entities.map((_, index) => index);
  const width = columns * 224 + 28;
  const nodes = new Map<string, Card>();
  model.entities.forEach((entity, index) => {
    const node = make("button", undefined, "node");
    node.type = "button";
    node.title = preview ? "Clique para editar. Arraste ou use Alt + setas para mover." :
      "Clique para ver registros. Arraste ou use Alt + setas para mover.";
    node.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight");
    node.setAttribute("aria-pressed", String(selected === entity.name));
    const affected = last?.entity === entity.name;
    if (affected) {
      node.classList.add(last.error ? "blocked" : "changed");
      if (animate) node.classList.add("step-motion");
    }

    const heading = make("span", preview ? entity.name : `${entity.name} · ${data.get(entity.name)!.length}`, "node-name");
    if (affected) heading.append(make("span", last.error ? "Bloqueada" : "Inserido", "node-status"));
    node.append(heading);
    const ports = new Map<string, HTMLElement>();
    for (const field of entity.fields) {
      const line = make("span", field.name, "field");
      if (affected && field.name === last.errorField) line.classList.add("field-error");
      if (field.primary) {
        line.classList.add("primary-key");
        line.append(make("span", preview ? "(PK)" : "PK", "key"));
      }
      if (field.ref) line.append(make("span", preview ? "(FK → " + field.ref + ")" : "FK", "key"));
      if (preview && field.type) line.append(make("span", fieldTypeLabels[field.type], "key"));
      node.append(line);
      ports.set(field.name, line);
    }
    const slot = layout[index];
    node.style.left = `${39 + slot % columns * 224}px`;
    board.append(node);
    nodes.set(entity.name, { node, ports, tier: Math.floor(slot / columns) });
  });
  let top = 32;
  for (let tier = 0; tier <= Math.floor(Math.max(...layout) / columns); tier++) {
    const items = [...nodes.values()].filter(item => item.tier === tier);
    items.forEach((item, index) => {
      item.node.style.top = `${top + (preview ? index * 48 : 0)}px`;
    });
    top = Math.max(...items.map(item => item.node.offsetTop + item.node.offsetHeight)) + (preview ? 56 : 76);
  }
  function fitBoard() {
    const items = [...nodes.values()];
    board.style.width = `${Math.max(width, ...items.map(({node}) => node.offsetLeft + node.offsetWidth + 40))}px`;
    board.style.height = `${Math.max(310, top - 35, ...items.map(({node}) => node.offsetTop + node.offsetHeight + 40))}px`;
  }

  function drawLinks(motion: boolean) {
    svg.replaceChildren();
    const boxes = new Map([...nodes].map(([name, {node}]) => [name, {
      left: node.offsetLeft, right: node.offsetLeft + node.offsetWidth,
      top: node.offsetTop, bottom: node.offsetTop + node.offsetHeight
    }]));
    const obstacles = [...boxes.values()];
    for (const entity of model.entities) {
      const from = nodes.get(entity.name)!;
      for (const field of entity.fields.filter(item => item.ref)) {
        const to = nodes.get(field.ref!)!;
        const endpoint = (item: Card, box: Box, key: string) => {
          const port = item.ports.get(key)!;
          return { box, y: box.top + port.offsetTop + port.offsetHeight / 2 };
        };
        const sourcePort = endpoint(from, boxes.get(entity.name)!, field.name);
        const targetKey = model.entities.find(item => item.name === field.ref)?.fields.find(item => item.primary);
        if (!to || !targetKey) continue;
        const targetPort = endpoint(to, boxes.get(field.ref!)!, targetKey.name);
        const points = routeLink(obstacles, sourcePort, targetPort) ?? routeLink(obstacles, sourcePort, targetPort, 2);
        if (!points) continue;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", "M " + points.map(point => point.join(" ")).join(" L "));
        const state = last?.entity !== entity.name ? "" :
          last.error ? (last.errorField === field.name ? " edge-error" : "") : " active";
        path.setAttribute("class", `edge${state}`);
        svg.append(path);
        if (preview) {
          const middle = path.getPointAtLength(path.getTotalLength() / 2);
          const badge = document.createElementNS(svg.namespaceURI, "text");
          badge.setAttribute("x", String(middle.x));
          badge.setAttribute("y", String(middle.y));
          badge.setAttribute("text-anchor", "middle");
          badge.setAttribute("dominant-baseline", "central");
          badge.textContent = field.unique || field.primary ? "1:1" : "1:N";
          svg.append(badge);
        }
        if (state && motion) {
          const trace = path.cloneNode() as SVGPathElement;
          trace.setAttribute("pathLength", "100");
          trace.setAttribute("class", `edge${state} trace`);
          svg.append(trace);
        }
        for (const [x, y] of [points[0], points.at(-1)!]) {
          const dot = document.createElementNS(svg.namespaceURI, "circle");
          dot.setAttribute("cx", String(x));
          dot.setAttribute("cy", String(y));
          dot.setAttribute("r", "3");
          dot.setAttribute("fill", "#a8c5e7");
          svg.append(dot);
        }
      }
    }
  }

  const placed: HTMLButtonElement[] = [];
  for (const entity of model.entities) {
    const { node } = nodes.get(entity.name)!;
    let suppressClick = false;
    node.onclick = event => {
      if (!suppressClick || event.detail === 0) onSelect(entity.name);
      suppressClick = false;
    };
    const moveTo = (x: number, y: number) => {
      node.style.left = `${Math.max(12, Math.round(x))}px`;
      node.style.top = `${Math.max(12, Math.round(y))}px`;
    };
    if (entity.position) moveTo(entity.position.x, entity.position.y);
    if (preview) {
      // Ao ampliar um cartão, preserve sua posição e libere espaço para os seguintes.
      const margin = 24;
      const overlaps = placed.some(other =>
        node.offsetLeft < other.offsetLeft + other.offsetWidth + margin &&
        node.offsetLeft + node.offsetWidth + margin > other.offsetLeft &&
        node.offsetTop < other.offsetTop + other.offsetHeight + margin &&
        node.offsetTop + node.offsetHeight + margin > other.offsetTop);
      if (overlaps) {
        const position = findVisiblePosition(board.parentElement!, [...placed, node], Number(board.style.zoom) || 1);
        moveTo(position.x, position.y);
      }
      placed.push(node);
    }
    if (!onMove) {
      node.title = "Use o editor visual para mover esta entidade.";
      node.style.cursor = "default";
      continue;
    }
    const remember = () => {
      onMove(entity.name, { x: node.offsetLeft, y: node.offsetTop });
    };
    node.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      suppressClick = false;
      const { pointerId, clientX, clientY } = event;
      const startX = node.offsetLeft;
      const startY = node.offsetTop;
      const scale = Number(board.style.zoom) || 1;
      let moved = false;
      node.setPointerCapture(pointerId);
      const move = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        const dx = event.clientX - clientX;
        const dy = event.clientY - clientY;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = suppressClick = true;
        node.classList.add("dragging");
        moveTo(startX + dx / scale, startY + dy / scale);
        fitBoard();
        drawLinks(false);
      };
      node.addEventListener("pointermove", move);
      node.addEventListener("lostpointercapture", () => {
        node.removeEventListener("pointermove", move);
        node.classList.remove("dragging");
        if (moved) remember();
      }, { once: true });
    });
    node.addEventListener("keydown", event => {
      const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (!event.altKey || !Object.hasOwn(directions, event.key)) return;
      event.preventDefault();
      const [x, y] = directions[event.key];
      moveTo(node.offsetLeft + x * 16, node.offsetTop + y * 16);
      fitBoard();
      drawLinks(false);
      node.scrollIntoView({ block: "nearest", inline: "nearest" });
      remember();
    });
  }
  fitBoard();
  drawLinks(animate);
}
