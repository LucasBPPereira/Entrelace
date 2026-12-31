"use strict";

const example = {
  name: "Agendamento de reuniões",
  entities: [
    { name: "Pessoa", fields: [{ name: "nome", required: true }] },
    { name: "Anfitrião", fields: [{ name: "pessoa_id", ref: "Pessoa", required: true, unique: true }] },
    { name: "Reunião", fields: [{ name: "titulo", required: true }, { name: "anfitriao_id", ref: "Anfitrião", required: true }, { name: "local_id", ref: "Local", required: true }] },
    { name: "Local", fields: [{ name: "nome", required: true }] },
    { name: "Convidado", fields: [{ name: "pessoa_id", ref: "Pessoa", required: true }, { name: "reuniao_id", ref: "Reunião", required: true }], uniqueTogether: ["pessoa_id", "reuniao_id"] }
  ],
  steps: [
    { label: "Cadastrar Ana como pessoa", entity: "Pessoa", values: { id: 1, nome: "Ana" } },
    { label: "Tornar Ana anfitriã", entity: "Anfitrião", values: { id: 1, pessoa_id: 1 } },
    { label: "Tentar criar reunião sem local", entity: "Reunião", values: { id: 1, titulo: "Planejamento", anfitriao_id: 1 } },
    { label: "Cadastrar a Sala Ipê", entity: "Local", values: { id: 1, nome: "Sala Ipê" } },
    { label: "Criar reunião na Sala Ipê", entity: "Reunião", values: { id: 1, titulo: "Planejamento", anfitriao_id: 1, local_id: 1 } },
    { label: "Cadastrar Bruno como pessoa", entity: "Pessoa", values: { id: 2, nome: "Bruno" } },
    { label: "Convidar Bruno para a reunião", entity: "Convidado", values: { id: 1, pessoa_id: 2, reuniao_id: 1 } }
  ]
};

const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const named = value => typeof value === "string" && value.trim() !== "";
const scalar = value => value === null || ["string", "number", "boolean"].includes(typeof value);
const validId = value => named(value) || Number.isSafeInteger(value);
const empty = value => value == null || value === "";

function validate(model) {
  if (!object(model) || !named(model.name) || !Array.isArray(model.entities) ||
      !model.entities.length || !Array.isArray(model.steps)) {
    throw Error("Informe name, pelo menos uma entidade em entities e uma lista steps.");
  }
  const names = new Set();
  for (const entity of model.entities) {
    if (!object(entity) || !named(entity.name) || names.has(entity.name) || !Array.isArray(entity.fields)) {
      throw Error("Cada entidade deve ter um name distinto e uma lista fields.");
    }
    names.add(entity.name);
    if (entity.position !== undefined && (!object(entity.position) ||
        ![entity.position.x, entity.position.y].every(value => Number.isSafeInteger(value) && value >= 0))) {
      throw Error(`Posição inválida em ${entity.name}.`);
    }
    const fields = new Set(["id"]);
    for (const field of entity.fields) {
      if (!object(field) || !named(field.name) || fields.has(field.name) ||
          (Object.hasOwn(field, "ref") && !named(field.ref)) ||
          ["required", "unique"].some(key => Object.hasOwn(field, key) && typeof field[key] !== "boolean")) {
        throw Error(`Campo inválido ou duplicado em ${entity.name}. O campo id já é incluído automaticamente.`);
      }
      fields.add(field.name);
    }
    if (Object.hasOwn(entity, "uniqueTogether") && (!Array.isArray(entity.uniqueTogether) ||
        entity.uniqueTogether.length < 2 || new Set(entity.uniqueTogether).size !== entity.uniqueTogether.length ||
        !entity.uniqueTogether.every(name => fields.has(name)))) {
      throw Error(`uniqueTogether inválido em ${entity.name}.`);
    }
  }
  for (const entity of model.entities) {
    for (const field of entity.fields) {
      if (field.ref && !names.has(field.ref)) throw Error(`${entity.name}.${field.name} referencia uma entidade inexistente.`);
    }
  }
  for (const step of model.steps) {
    if (!object(step) || !named(step.label) || !names.has(step.entity) || !object(step.values)) {
      throw Error("Cada etapa deve ter label, uma entity existente e um objeto values.");
    }
    const entity = model.entities.find(item => item.name === step.entity);
    const fields = new Set(["id", ...entity.fields.map(field => field.name)]);
    if (Object.entries(step.values).some(([key, value]) => !fields.has(key) || !scalar(value))) {
      throw Error(`Campo desconhecido ou valor não escalar na etapa: ${step.label}.`);
    }
  }
  return model;
}

function simulate(model, cursor) {
  const data = new Map(model.entities.map(entity => [entity.name, []]));
  const results = [];
  for (const step of model.steps.slice(0, cursor)) {
    const entity = model.entities.find(item => item.name === step.entity);
    const rows = data.get(entity.name);
    const values = step.values;
    const valueFor = key => Object.hasOwn(values, key) ? values[key] : null;
    const id = valueFor("id");
    let error = "";
    let errorField;
    if (!validId(id)) error = "Informe um id inteiro ou um texto não vazio.";
    else if (rows.some(row => row.id === id)) error = `O id ${id} já existe.`;
    for (const field of entity.fields) {
      if (error) break;
      const value = valueFor(field.name);
      if (empty(value)) {
        if (field.required) error = `O campo ${field.name} é obrigatório${field.ref ? ` (selecione um registro de ${field.ref})` : ""}.`;
      } else if (field.ref && !data.get(field.ref).some(row => row.id === value)) {
        error = `${field.name}: não existe um registro de ${field.ref} com id ${value}.`;
      } else if (field.unique && rows.some(row => row[field.name] === value)) {
        error = `O valor de ${field.name} já está vinculado a outro registro.`;
      }
      if (error) errorField = field.name;
    }
    const keys = entity.uniqueTogether;
    if (!error && keys?.every(key => !empty(valueFor(key))) &&
        rows.some(row => keys.every(key => row[key] === valueFor(key)))) {
      error = `Já existe um registro com a combinação ${keys.join(" + ")}.`;
    }
    if (!error) rows.push(Object.fromEntries(["id", ...entity.fields.map(field => field.name)].map(key => [key, valueFor(key)])));
    results.push({ error, errorField, entity: entity.name, id });
  }
  return { data, results };
}

function routeLink(boxes, from, to, gap = 9) {
  const ports = ({ box, y }) => [
    { x: box.left, y, exit: box.left - gap },
    { x: box.right, y, exit: box.right + gap }
  ];
  const obstacles = boxes.map(box => ({
    left: box.left - gap, right: box.right + gap,
    top: box.top - gap, bottom: box.bottom + gap
  }));
  const clear = (x1, y1, x2, y2, barriers) => !barriers.some(box =>
    y1 === y2
      ? y1 > box.top && y1 < box.bottom && Math.min(x1, x2) < box.right && Math.max(x1, x2) > box.left
      : x1 > box.left && x1 < box.right && Math.min(y1, y2) < box.bottom && Math.max(y1, y2) > box.top
  );
  const exits = endpoint => ports(endpoint).filter(port => port.exit >= 0 &&
    clear(port.x, port.y, port.exit, port.y, obstacles.filter((_, index) => boxes[index] !== endpoint.box)));
  const starts = exits(from);
  const ends = exits(to);
  if (!starts.length || !ends.length) return null;

  // The expanded card edges form the corridors of the orthogonal routing grid.
  const xs = [...new Set(obstacles.flatMap(box => [box.left, box.right]).filter(x => x >= 0))].sort((a, b) => a - b);
  const ys = [...new Set([from.y, to.y, ...obstacles.flatMap(box => [box.top, box.bottom]).filter(y => y >= 0)])].sort((a, b) => a - b);
  const queue = [];
  const best = new Map();
  const offer = (col, row, axis, cost, previous, start) => {
    const key = (row * xs.length + col) * 2 + axis;
    if (best.has(key) && best.get(key).cost <= cost) return;
    const score = cost + Math.min(...ends.map(end => Math.abs(end.exit - xs[col]) + Math.abs(end.y - ys[row])));
    const item = { col, row, axis, cost, score, key, previous, start };
    best.set(key, item);
    queue.push(item);
  };
  for (const start of starts) offer(xs.indexOf(start.exit), ys.indexOf(start.y), 0, 0, null, start);

  let finish;
  while (queue.length) {
    let index = 0;
    for (let candidate = 1; candidate < queue.length; candidate++) {
      if (queue[candidate].score < queue[index].score) index = candidate;
    }
    const [current] = queue.splice(index, 1);
    if (finish && current.score >= finish.cost) break;
    if (best.get(current.key) !== current) continue;
    const {col, row, axis, cost, start} = current;
    const x = xs[col];
    const y = ys[row];
    const end = ends.find(port => port.exit === x && port.y === y);
    if (end && (!finish || cost + axis * 18 < finish.cost)) {
      finish = { current, end, cost: cost + axis * 18 };
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = xs[col + dx];
      const nextY = ys[row + dy];
      if (nextX === undefined || nextY === undefined || !clear(x, y, nextX, nextY, obstacles)) continue;
      const nextAxis = Number(dy !== 0);
      const distance = Math.abs(nextX - x) + Math.abs(nextY - y);
      offer(col + dx, row + dy, nextAxis, cost + distance + (axis === nextAxis ? 0 : 18), current, start);
    }
  }
  if (!finish) return null;
  const points = [[finish.end.x, finish.end.y]];
  for (let item = finish.current; item; item = item.previous) points.push([xs[item.col], ys[item.row]]);
  points.push([finish.current.start.x, finish.current.start.y]);
  return points.reverse();
}

if (typeof module !== "undefined") module.exports = { example, validate, simulate, routeLink };
if (typeof document !== "undefined") start();

function start() {
  const get = id => document.getElementById(id);
  const make = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const storageKey = "entrelace-model-v1";
  let model = example;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) model = validate(JSON.parse(saved));
  } catch { /* A missing or invalid saved model does not prevent startup. */ }
  let cursor = 0;
  let selected = model.entities[0].name;
  const viewport = get("diagram").parentElement;

  function saveModel() {
    try { localStorage.setItem(storageKey, JSON.stringify(model)); }
    catch { get("result").textContent += " O navegador não permitiu salvar o modelo localmente."; }
  }

  viewport.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(".node")) return;
    const startX = event.clientX + viewport.scrollLeft;
    const startY = event.clientY + viewport.scrollTop;
    const pointer = event.pointerId;
    viewport.setPointerCapture(pointer);
    viewport.classList.add("panning");
    const move = event => {
      if (event.pointerId !== pointer) return;
      viewport.scrollLeft = startX - event.clientX;
      viewport.scrollTop = startY - event.clientY;
    };
    viewport.addEventListener("pointermove", move);
    viewport.addEventListener("lostpointercapture", () => {
      viewport.removeEventListener("pointermove", move);
      viewport.classList.remove("panning");
    }, { once: true });
  });

  get("reset-layout").onclick = () => {
    for (const entity of model.entities) delete entity.position;
    viewport.scrollTo(0, 0);
    render();
    saveModel();
  };

  function diagram(data, last, animate) {
    const board = get("diagram");
    const svg = get("links");
    board.replaceChildren(svg);
    svg.replaceChildren();
    const columns = Math.min(3, model.entities.length);
    const layout = model.entities.map((_, index) => index);
    const width = columns * 224 + 28;
    const nodes = new Map();
    model.entities.forEach((entity, index) => {
      const node = make("button", undefined, "node");
      node.type = "button";
      node.title = "Clique para ver registros. Arraste ou use Alt + setas para mover.";
      node.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight");
      node.setAttribute("aria-pressed", String(selected === entity.name));
      const affected = last?.entity === entity.name;
      if (affected) {
        node.classList.add(last.error ? "blocked" : "changed");
        if (animate) node.classList.add("step-motion");
      }
      node.onclick = () => {
        selected = entity.name;
        for (const [name, item] of nodes) item.node.setAttribute("aria-pressed", String(name === selected));
        records(data);
      };
      const heading = make("span", `${entity.name} · ${data.get(entity.name).length}`, "node-name");
      if (affected) heading.append(make("span", last.error ? "Bloqueada" : "Inserido", "node-status"));
      node.append(heading);
      const ports = new Map();
      for (const field of [{ name: "id", primary: true }, ...entity.fields]) {
        const line = make("span", field.name, "field");
        if (affected && field.name === last.errorField) line.classList.add("field-error");
        if (field.primary || field.ref) line.append(make("span", field.primary ? "PK" : "FK", "key"));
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
      for (const item of items) item.node.style.top = `${top}px`;
      top += Math.max(0, ...items.map(item => item.node.offsetHeight)) + 76;
    }
    function fitBoard() {
      const items = [...nodes.values()];
      board.style.width = `${Math.max(width, ...items.map(({node}) => node.offsetLeft + node.offsetWidth + 40))}px`;
      board.style.height = `${Math.max(310, top - 35, ...items.map(({node}) => node.offsetTop + node.offsetHeight + 40))}px`;
    }

    function drawLinks(motion) {
      svg.replaceChildren();
      const boxes = new Map([...nodes].map(([name, {node}]) => [name, {
        left: node.offsetLeft, right: node.offsetLeft + node.offsetWidth,
        top: node.offsetTop, bottom: node.offsetTop + node.offsetHeight
      }]));
      const obstacles = [...boxes.values()];
      for (const entity of model.entities) {
        const from = nodes.get(entity.name);
        for (const field of entity.fields.filter(item => item.ref)) {
          const to = nodes.get(field.ref);
          const endpoint = (item, box, key) => {
            const port = item.ports.get(key);
            return { box, y: box.top + port.offsetTop + port.offsetHeight / 2 };
          };
          const sourcePort = endpoint(from, boxes.get(entity.name), field.name);
          const targetPort = endpoint(to, boxes.get(field.ref), "id");
          const points = routeLink(obstacles, sourcePort, targetPort) ?? routeLink(obstacles, sourcePort, targetPort, 2);
          if (!points) continue;
          const path = document.createElementNS(svg.namespaceURI, "path");
          path.setAttribute("d", "M " + points.map(point => point.join(" ")).join(" L "));
          const state = last?.entity !== entity.name ? "" :
            last.error ? (last.errorField === field.name ? " edge-error" : "") : " active";
          path.setAttribute("class", `edge${state}`);
          svg.append(path);
          if (state && motion) {
            const trace = path.cloneNode();
            trace.setAttribute("pathLength", "100");
            trace.setAttribute("class", `edge${state} trace`);
            svg.append(trace);
          }
          for (const [x, y] of [points[0], points.at(-1)]) {
            const dot = document.createElementNS(svg.namespaceURI, "circle");
            dot.setAttribute("cx", x);
            dot.setAttribute("cy", y);
            dot.setAttribute("r", 3);
            dot.setAttribute("fill", "#a8c5e7");
            svg.append(dot);
          }
        }
      }
    }

    for (const entity of model.entities) {
      const { node } = nodes.get(entity.name);
      let suppressClick = false;
      const select = node.onclick;
      node.onclick = event => {
        if (!suppressClick || event.detail === 0) select();
        suppressClick = false;
      };
      const moveTo = (x, y) => {
        node.style.left = `${Math.max(12, Math.round(x))}px`;
        node.style.top = `${Math.max(12, Math.round(y))}px`;
      };
      const remember = () => {
        entity.position = { x: node.offsetLeft, y: node.offsetTop };
        saveModel();
      };
      if (entity.position) moveTo(entity.position.x, entity.position.y);
      node.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        suppressClick = false;
        const { pointerId, clientX, clientY } = event;
        const startX = node.offsetLeft;
        const startY = node.offsetTop;
        let moved = false;
        node.setPointerCapture(pointerId);
        const move = event => {
          if (event.pointerId !== pointerId) return;
          const dx = event.clientX - clientX;
          const dy = event.clientY - clientY;
          if (!moved && Math.hypot(dx, dy) < 5) return;
          moved = suppressClick = true;
          node.classList.add("dragging");
          moveTo(startX + dx, startY + dy);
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
        const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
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

  function records(data) {
    const entity = model.entities.find(item => item.name === selected);
    const rows = data.get(selected);
    get("record-title").textContent = `Registros · ${selected}`;
    get("record-description").textContent = `${rows.length} no estado atual`;
    const relations = model.entities.flatMap(source => source.fields.filter(field =>
      field.ref && (source.name === selected || field.ref === selected)
    ).map(field => make("div", `${field.ref}.id → ${source.name}.${field.name} · ${field.unique ? "1:1" : "1:N"} · referência ${field.required ? "obrigatória" : "opcional"}`)));
    get("relations").replaceChildren(...relations);
    const container = get("rows");
    if (!rows.length) {
      container.replaceChildren(make("p", "Nenhum registro nesta etapa."));
      return;
    }
    const names = ["id", ...entity.fields.map(field => field.name)];
    const table = make("table");
    const header = table.createTHead().insertRow();
    for (const name of names) {
      const cell = make("th", name);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const line = body.insertRow();
      for (const name of names) line.append(make("td", row[name] ?? "—"));
    }
    container.replaceChildren(table);
  }

  function render(animate = false) {
    const { data, results } = simulate(model, cursor);
    const last = results.at(-1);
    get("title").textContent = model.name;
    get("count").textContent = `${model.entities.length} entidades`;
    get("progress").textContent = `${cursor} de ${model.steps.length} etapas executadas`;
    const steps = get("steps");
    steps.replaceChildren(...model.steps.map((step, index) => {
      const result = results[index];
      const item = make("li", undefined, result ? (result.error ? "failed" : "done") : (index === cursor ? "current" : ""));
      if (index === cursor) item.setAttribute("aria-current", "step");
      const marker = make("span", result ? (result.error ? "!" : "✓") : index + 1, "step-no");
      marker.setAttribute("aria-label", result ? (result.error ? "Bloqueada" : "Executada") : `Etapa ${index + 1}`);
      item.append(marker, make("span", step.label));
      return item;
    }));
    if (steps.children[cursor - 1]) {
      const item = steps.children[cursor - 1];
      if (item.offsetTop < steps.offsetTop + steps.scrollTop) steps.scrollTop = item.offsetTop - steps.offsetTop;
      else if (item.offsetTop + item.offsetHeight > steps.offsetTop + steps.scrollTop + steps.clientHeight) {
        steps.scrollTop = item.offsetTop + item.offsetHeight - steps.offsetTop - steps.clientHeight;
      }
    } else steps.scrollTop = 0;
    const result = get("result");
    result.classList.toggle("failed", Boolean(last?.error));
    result.textContent = last ? (last.error
      ? `Bloqueada: ${last.error} Nenhum registro foi criado.`
      : `Registro ${last.id} inserido em ${last.entity}.${cursor === model.steps.length ? " Simulação concluída." : ""}`)
      : (model.steps.length ? "Execute a primeira etapa para criar um registro." : "Este modelo não tem etapas de simulação.");
    get("back").disabled = get("reset").disabled = cursor === 0;
    get("next").disabled = cursor === model.steps.length;
    diagram(data, last, animate);
    records(data);
  }

  get("next").onclick = () => { selected = model.steps[cursor++].entity; render(true); };
  get("back").onclick = () => { cursor--; selected = model.steps[cursor - 1]?.entity ?? model.entities[0].name; render(); };
  get("reset").onclick = () => { cursor = 0; selected = model.entities[0].name; render(); };

  const editor = get("editor");
  const source = createJsonEditor(get("source"), get("code-highlight"), get("code-lines"));
  const error = get("error");
  const visual = get("visual-editor");
  let draft;
  let mode = "visual";

  function editorButton(label, action) {
    const button = make("button", label);
    button.type = "button";
    button.onclick = action;
    return button;
  }

  function control(label, input) {
    const wrapper = make("label", label);
    wrapper.append(input);
    return wrapper;
  }

  function input(label, value, update) {
    const field = make("input");
    field.value = value;
    field.oninput = () => update(field.value);
    return control(label, field);
  }

  function checkbox(label, value, update) {
    const field = make("input");
    field.type = "checkbox";
    field.checked = Boolean(value);
    field.onchange = () => update(field.checked);
    return control(label, field);
  }

  function uniqueName(prefix, names) {
    let index = 1;
    while (names.includes(`${prefix} ${index}`)) index++;
    return `${prefix} ${index}`;
  }

  function renderEditor() {
    visual.replaceChildren(input("Nome do diagrama", draft.name, name => { draft.name = name; }));
    const entitySelectors = [];
    const refreshEntitySelectors = () => {
      for (const { select, current, optional } of entitySelectors) {
        const options = draft.entities.map(entity => make("option", entity.name));
        if (optional) {
          const none = make("option", "Sem referência");
          none.value = "";
          options.unshift(none);
        }
        select.replaceChildren(...options);
        select.value = current() ?? "";
      }
    };
    const entitySelect = (label, current, update, optional = false) => {
      const select = make("select");
      select.setAttribute("aria-label", label);
      entitySelectors.push({ select, current, optional });
      select.onchange = () => update(select.value);
      return control(label, select);
    };
    const renameInput = (label, current, taken, rename) => {
      const field = make("input");
      field.value = current();
      field.onchange = () => {
        const name = field.value.trim();
        if (!name || taken(name)) {
          field.value = current();
          error.textContent = "Use um nome não vazio e que ainda não esteja em uso.";
          return;
        }
        rename(name);
        field.value = name;
        error.textContent = "";
      };
      return control(label, field);
    };
    const entities = make("section", undefined, "editor-section");
    const entityHead = make("div", undefined, "editor-bar");
    entityHead.append(make("h3", "Entidades"), editorButton("Adicionar entidade", () => {
      draft.entities.push({ name: uniqueName("Entidade", draft.entities.map(item => item.name)), fields: [] });
      renderEditor();
    }));
    entities.append(entityHead);
    const stepFieldLabels = [];
    for (const entity of draft.entities) {
      const card = make("div", undefined, "editor-card");
      const heading = make("div", undefined, "editor-bar");
      heading.append(renameInput("Nome da entidade", () => entity.name,
        name => draft.entities.some(item => item !== entity && item.name === name), name => {
          const previous = entity.name;
          for (const item of draft.entities) {
            for (const field of item.fields) if (field.ref === previous) field.ref = name;
          }
          for (const step of draft.steps) if (step.entity === previous) step.entity = name;
          entity.name = name;
          refreshEntitySelectors();
        }), editorButton("Excluir entidade", () => {
          const used = draft.steps.some(step => step.entity === entity.name) ||
            draft.entities.some(item => item !== entity && item.fields.some(field => field.ref === entity.name));
          if (used) {
            error.textContent = "Remova as relações e etapas que usam esta entidade antes de excluí-la.";
            return;
          }
          draft.entities = draft.entities.filter(item => item !== entity);
          error.textContent = "";
          renderEditor();
        }));
      card.append(heading, make("p", "id · chave primária automática"));
      for (const field of entity.fields) {
        const row = make("div", undefined, "editor-field");
        row.append(renameInput("Campo", () => field.name,
          name => name === "id" || entity.fields.some(item => item !== field && item.name === name), name => {
            const previous = field.name;
            for (const step of draft.steps.filter(item => item.entity === entity.name)) {
              if (!Object.hasOwn(step.values, previous)) continue;
              const values = Object.entries(step.values).filter(([key]) => key !== previous);
              step.values = Object.fromEntries([...values, [name, step.values[previous]]]);
            }
            if (entity.uniqueTogether) entity.uniqueTogether = entity.uniqueTogether.map(key => key === previous ? name : key);
            field.name = name;
            for (const item of stepFieldLabels) if (item.field === field) item.label.textContent = name;
          }),
          entitySelect("Referencia", () => field.ref, name => {
            if (name) field.ref = name;
            else delete field.ref;
          }, true),
          checkbox("Obrigatório", field.required, value => { field.required = value; }),
          checkbox("Único", field.unique, value => { field.unique = value; }),
          editorButton("Excluir campo", () => {
            entity.fields = entity.fields.filter(item => item !== field);
            for (const step of draft.steps.filter(item => item.entity === entity.name)) delete step.values[field.name];
            if (entity.uniqueTogether?.includes(field.name)) delete entity.uniqueTogether;
            renderEditor();
          }));
        card.append(row);
      }
      card.append(editorButton("Adicionar campo", () => {
        entity.fields.push({ name: uniqueName("campo", entity.fields.map(field => field.name)) });
        renderEditor();
      }));
      entities.append(card);
    }
    if (!draft.entities.length) entities.append(make("p", "Adicione a primeira entidade para começar."));
    visual.append(entities);

    const steps = make("section", undefined, "editor-section");
    const stepHead = make("div", undefined, "editor-bar");
    const addStep = editorButton("Adicionar etapa", () => {
      const entity = draft.entities[0].name;
      draft.steps.push({ label: `Inserir em ${entity}`, entity, values: {} });
      renderEditor();
    });
    addStep.disabled = !draft.entities.length;
    stepHead.append(make("h3", "Etapas da simulação"), addStep);
    steps.append(stepHead, make("p", "Deixe um campo vazio para testar sua ausência. IDs de referência devem corresponder aos de etapas anteriores. Use aspas se quiser que um número seja tratado como texto."));
    draft.steps.forEach((step, index) => {
      const card = make("div", undefined, "editor-card");
      const actions = make("div", undefined, "editor-bar");
      const move = (label, offset) => {
        const button = editorButton(label, () => {
          const [item] = draft.steps.splice(index, 1);
          draft.steps.splice(index + offset, 0, item);
          renderEditor();
        });
        button.disabled = !draft.steps[index + offset];
        return button;
      };
      actions.append(make("strong", `Etapa ${index + 1}`), move("Subir", -1), move("Descer", 1),
        editorButton("Excluir etapa", () => { draft.steps.splice(index, 1); renderEditor(); }));
      const settings = make("div", undefined, "editor-values");
      settings.append(input("Descrição da etapa", step.label, value => { step.label = value; }),
        entitySelect("Entidade", () => step.entity, name => {
          step.entity = name;
          const fields = new Set(["id", ...draft.entities.find(item => item.name === name).fields.map(field => field.name)]);
          step.values = Object.fromEntries(Object.entries(step.values).filter(([key]) => fields.has(key)));
          renderEditor();
        }));
      const values = make("div", undefined, "editor-values");
      const entity = draft.entities.find(item => item.name === step.entity);
      for (const field of [{ name: "id" }, ...entity.fields]) {
        const existing = Object.hasOwn(step.values, field.name) ? JSON.stringify(step.values[field.name]) : "";
        const entry = input(field.name, existing, value => {
          if (!value.trim()) {
            delete step.values[field.name];
            return;
          }
          let parsed = value;
          try {
            const decoded = JSON.parse(value);
            if (scalar(decoded)) parsed = decoded;
          } catch { /* Plain text does not require quotes. */ }
          Object.defineProperty(step.values, field.name, { value: parsed, writable: true, enumerable: true, configurable: true });
        });
        stepFieldLabels.push({ field, label: entry.firstChild });
        values.append(entry);
      }
      card.append(actions, settings, values);
      steps.append(card);
    });
    visual.append(steps);
    refreshEntitySelectors();
  }

  function setMode(nextMode) {
    mode = nextMode;
    visual.hidden = mode !== "visual";
    get("json-editor").hidden = mode !== "json";
    for (const tabMode of ["visual", "json"]) {
      const tab = get(`${tabMode}-tab`);
      tab.setAttribute("aria-selected", String(tabMode === mode));
      tab.tabIndex = tabMode === mode ? 0 : -1;
    }
    if (mode === "visual") renderEditor();
    else source.value = JSON.stringify(draft, null, 2);
  }

  function showModel(value) {
    draft = structuredClone(value);
    error.textContent = "";
    setMode(mode);
  }
  function openEditor(value, title) {
    mode = "visual";
    get("editor-title").textContent = title;
    showModel(value);
    editor.showModal();
  }
  get("edit").onclick = () => openEditor(model, "Editar modelo");
  get("new-model").onclick = () => openEditor({ name: "Novo diagrama", entities: [], steps: [] }, "Novo diagrama");
  get("json-tab").onclick = () => { if (mode === "visual") setMode("json"); };
  get("visual-tab").onclick = () => {
    if (mode === "visual") return;
    try {
      const value = JSON.parse(source.value);
      draft = object(value) && Array.isArray(value.entities) && !value.entities.length &&
        Array.isArray(value.steps) && !value.steps.length && typeof value.name === "string" ? value : validate(value);
      error.textContent = "";
      setMode("visual");
    } catch (failure) { error.textContent = failure.message; }
  };
  get("visual-tab").parentElement.addEventListener("keydown", event => {
    const tabs = [get("visual-tab"), get("json-tab")];
    const current = tabs.indexOf(event.target);
    if (current === -1 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const target = tabs[event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - current];
    tabs[current].tabIndex = -1;
    target.tabIndex = 0;
    target.focus();
  });
  const readDraft = () => validate(mode === "json" ? JSON.parse(source.value) : draft);
  get("cancel").onclick = () => editor.close();
  get("import").onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    try {
      if (!file) return;
      if (!/\.json$/i.test(file.name)) throw Error("Anexe um arquivo com extensão .json.");
      showModel(validate(JSON.parse(await file.text())));
    } catch (failure) { error.textContent = failure.message; }
    finally { input.value = ""; }
  };
  get("export").onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(model, null, 2)], { type: "application/json" }));
    const link = make("a");
    link.href = url;
    link.download = "modelo-entrelace.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  get("model-form").onsubmit = event => {
    event.preventDefault();
    try {
      const value = readDraft();
      model = value;
      cursor = 0;
      selected = model.entities[0].name;
      editor.close();
      render();
      saveModel();
    } catch (failure) { error.textContent = failure.message; }
  };
  render();
}
