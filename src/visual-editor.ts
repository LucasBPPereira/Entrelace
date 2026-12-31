import { scalar, type Field, type Model, type Value } from "./model";

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function editorButton(label: string, action: () => void) {
  const button = make("button", label);
  button.type = "button";
  button.onclick = action;
  return button;
}

function control(label: string, input: HTMLElement) {
  const wrapper = make("label", label);
  wrapper.append(input);
  return wrapper;
}

function input(label: string, value: string, update: (value: string) => void) {
  const field = make("input");
  field.value = value;
  field.oninput = () => update(field.value);
  return control(label, field);
}

function checkbox(label: string, value: boolean | undefined, update: (value: boolean) => void) {
  const field = make("input");
  field.type = "checkbox";
  field.checked = Boolean(value);
  field.onchange = () => update(field.checked);
  return control(label, field);
}

function uniqueName(prefix: string, names: string[]) {
  let index = 1;
  while (names.includes(`${prefix} ${index}`)) index++;
  return `${prefix} ${index}`;
}

export function mountVisualEditor(visual: HTMLElement, draft: Model, error: HTMLElement) {
  const renderEditor = () => mountVisualEditor(visual, draft, error);
  visual.replaceChildren(input("Nome do diagrama", draft.name, name => { draft.name = name; }));
  const entitySelectors: {select: HTMLSelectElement; current: () => string | undefined; optional: boolean}[] = [];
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
  const entitySelect = (label: string, current: () => string | undefined, update: (value: string) => void, optional = false) => {
    const select = make("select");
    select.setAttribute("aria-label", label);
    entitySelectors.push({ select, current, optional });
    select.onchange = () => update(select.value);
    return control(label, select);
  };
  const renameInput = (label: string, current: () => string, taken: (name: string) => boolean, rename: (name: string) => void) => {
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
  const stepFieldLabels: {field: Field; label: ChildNode}[] = [];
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
    const move = (label: string, offset: number) => {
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
        const fields = new Set(["id", ...draft.entities.find(item => item.name === name)!.fields.map(field => field.name)]);
        step.values = Object.fromEntries(Object.entries(step.values).filter(([key]) => fields.has(key)));
        renderEditor();
      }));
    const values = make("div", undefined, "editor-values");
    const entity = draft.entities.find(item => item.name === step.entity)!;
    for (const field of [{ name: "id" }, ...entity.fields]) {
      const existing = Object.hasOwn(step.values, field.name) ? JSON.stringify(step.values[field.name]) : "";
      const entry = input(field.name, existing, value => {
        if (!value.trim()) {
          delete step.values[field.name];
          return;
        }
        let parsed: Value = value;
        try {
          const decoded = JSON.parse(value);
          if (scalar(decoded)) parsed = decoded;
        } catch { /* Plain text does not require quotes. */ }
        Object.defineProperty(step.values, field.name, { value: parsed, writable: true, enumerable: true, configurable: true });
      });
      stepFieldLabels.push({ field, label: entry.firstChild! });
      values.append(entry);
    }
    card.append(actions, settings, values);
    steps.append(card);
  });
  visual.append(steps);
  refreshEntitySelectors();
}
