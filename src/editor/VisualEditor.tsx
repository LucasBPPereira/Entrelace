import { useEffect, useRef, useState } from "react";
import { fieldTypeLabels, type FieldType, type Model } from "../model";
import { Icon } from "./Icon";
import { Steps } from "./Steps";

export type Update = (change: (draft: Model) => void) => void;

function NameInput({label, name, commit}: {
  label: string;
  name: string;
  commit: (input: HTMLInputElement) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current!.value = name; }, [name]);
  return <input ref={input} aria-label={label} defaultValue={name} onBlur={event => commit(event.target)} />;
}

function uniqueName(prefix: string, items: { name: string }[]) {
  let index = 1;
  while (items.some(item => item.name === prefix + " " + index)) index++;
  return prefix + " " + index;
}

type Props = {
  model: Model;
  update: Update;
  error: (message: string) => void;
};

export function VisualEditor({ model, update, error }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [menu, setMenu] = useState<number | null>(null);
  const dragging = useRef<number | null>(null);
  const query = search.trim().toLocaleLowerCase();
  const matches = (name: string) => name.toLocaleLowerCase().includes(query);

  function rename(input: HTMLInputElement, index: number, fieldIndex?: number) {
    const name = input.value.trim();
    const entity = model.entities[index];
    const field = fieldIndex === undefined ? null : entity.fields[fieldIndex];
    const previous = field?.name ?? entity.name;
    input.value = name;
    if (name === previous) return;
    const taken = field ? entity.fields.some(item => item.name === name)
      : model.entities.some(item => item.name === name);
    if (!name || taken) {
      input.value = previous;
      error("Use um nome não vazio que ainda não esteja em uso.");
      return;
    }
    update(draft => {
      const item = draft.entities[index];
      if (fieldIndex === undefined) {
        item.name = name;
        for (const other of draft.entities) {
          for (const ref of other.fields) if (ref.ref === previous) ref.ref = name;
        }
        for (const step of draft.steps) {
          if (step.entity !== previous) continue;
          if (step.label === "Inserir em " + previous) step.label = "Inserir em " + name;
          step.entity = name;
        }
      } else {
        item.fields[fieldIndex].name = name;
        if (item.uniqueTogether) item.uniqueTogether = item.uniqueTogether.map(key => key === previous ? name : key);
        for (const step of draft.steps) {
          if (step.entity !== entity.name || !Object.hasOwn(step.values, previous)) continue;
          step.values = { ...step.values, [name]: step.values[previous] };
          delete step.values[previous];
        }
      }
    });
  }

  function reorder(from: number, to: number) {
    if (from === to || !model.entities[to]) return;
    update(draft => {
      const [item] = draft.entities.splice(from, 1);
      draft.entities.splice(to, 0, item);
    });
    setMenu(null);
  }

  const visible = model.entities.map((entity, index) => ({entity, index,
    count: entity.fields.filter(field => field.ref).length}))
    .filter(({entity, count}) => (matches(entity.name) || entity.fields.some(field => matches(field.name))) &&
      (filter === "all" || (filter === "with" ? count > 0 : count === 0)));

  return <>
    <label className="diagram-name">Nome do diagrama
      <span><input value={model.name} onChange={event => update(draft => { draft.name = event.target.value; })} />
        <Icon name="pencil" /></span>
    </label>
    <div className="search-row">
      <small title="Entidades visíveis" aria-label={visible.length + " entidades visíveis"}>{visible.length}</small>
      <label><Icon name="search" /><input aria-label="Buscar entidade ou campo" placeholder="Buscar entidade ou campo..."
        value={search} onChange={event => setSearch(event.target.value)} /></label>
      <select aria-label="Filtrar entidades" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">Todos</option>
        <option value="with">Com referência</option>
        <option value="without">Sem referência</option>
      </select>
      <button type="button" className="outline-add" title="Adicionar entidade" aria-label="Adicionar entidade" onClick={() => {
        setSearch("");
        setFilter("all");
        update(draft => draft.entities.push({name: uniqueName("Entidade", draft.entities), fields: []}));
        requestAnimationFrame(() => {
          const card = document.querySelector<HTMLElement>(".entity-list article:last-child");
          card?.scrollIntoView({block: "nearest"});
          card?.querySelector<HTMLInputElement>(".entity-title input")?.select();
        });
      }}><Icon name="add" /></button>
    </div>
    <div className="entity-scroll" role="region" aria-label="Entidades e etapas">
    <div className="entity-list">
      {!visible.length && <p>{model.entities.length ? "Nenhum resultado para este filtro." : "Adicione uma entidade ou anexe um modelo JSON."}</p>}
      {visible.map(({entity, index, count}) => <article key={index} data-entity={entity.name}
        onDragOver={event => event.preventDefault()} onDrop={event => {
          event.preventDefault();
          if (dragging.current !== null) reorder(dragging.current, index);
          dragging.current = null;
        }}>
        <div className="entity-title">
          <span className="grip" draggable onDragStart={event => {
            dragging.current = index;
            event.dataTransfer.setData("text/plain", entity.name);
          }} onDragEnd={() => { dragging.current = null; }} title="Arraste para reordenar">⠿</span>
          <NameInput label="Nome da entidade" name={entity.name} commit={input => rename(input, index)} />
          <small>{count} {count === 1 ? "relação" : "relações"}</small>
          <button type="button" className="plain" aria-label={"Ações de " + entity.name} aria-expanded={menu === index}
            onClick={() => setMenu(menu === index ? null : index)}>•••</button>
          {menu === index && <div className="entity-menu">
            <button type="button" disabled={!index} onClick={() => reorder(index, index - 1)}>Mover para cima</button>
            <button type="button" disabled={index === model.entities.length - 1} onClick={() => reorder(index, index + 1)}>Mover para baixo</button>
            <button type="button" onClick={() => {
              setMenu(null);
              if (model.steps.some(step => step.entity === entity.name) ||
                  model.entities.some(other => other !== entity && other.fields.some(field => field.ref === entity.name))) {
                error("Remova as relações e etapas que usam esta entidade antes de excluí-la.");
                return;
              }
              update(draft => draft.entities.splice(index, 1));
            }}>Excluir entidade</button>
          </div>}
        </div>
        {entity.fields.length > 0 && <div className="field-grid field-head">
          <span>Campo</span><span>Tipo</span><span>Referência</span><span title="Chave primária">PK</span>
          <span title="Obrigatório">Obrig.</span><span>Único</span><span>Ações</span>
        </div>}
        {entity.fields.map((field, i) => <div className="field-grid" key={i}>
          <NameInput label="Campo" name={field.name} commit={input => rename(input, index, i)} />
          <select aria-label="Tipo de dado" value={field.type ?? ""} onChange={event => update(draft => {
            draft.entities[index].fields[i].type = event.target.value as FieldType;
          })}>
            {!field.type && <option value="" disabled>Escolher</option>}
            {Object.entries(fieldTypeLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select>
          <select aria-label="Referência" value={field.ref ?? ""} onChange={event => update(draft => {
            const target = draft.entities[index].fields[i];
            if (event.target.value) target.ref = event.target.value;
            else delete target.ref;
          })}>
            <option value="">Sem referência</option>
            {model.entities.map(item => <option key={item.name} value={item.name}>→ {item.name}</option>)}
          </select>
          <input type="checkbox" aria-label="Chave primária" checked={Boolean(field.primary)} onChange={event => update(draft => {
            const fields = draft.entities[index].fields;
            for (const item of fields) delete item.primary;
            if (event.target.checked) fields[i].primary = true;
          })} />
          {(["required","unique"] as const).map(flag => <input key={flag} type="checkbox"
            aria-label={flag === "required" ? "Obrigatório" : "Único"} checked={Boolean(field.primary || field[flag])}
            disabled={field.primary}
            onChange={event => update(draft => { draft.entities[index].fields[i][flag] = event.target.checked; })} />)}
          <button type="button" aria-label="Excluir campo" className="plain remove" onClick={() => update(draft => {
            const item = draft.entities[index];
            item.fields.splice(i, 1);
            if (item.uniqueTogether?.includes(field.name)) delete item.uniqueTogether;
            for (const step of draft.steps) if (step.entity === entity.name) delete step.values[field.name];
          })}><Icon name="trash" /></button>
          {field.ref && <span className="ref-detail">↳ FK · {field.unique || field.primary ? "1:1" : "1:N"} para {field.ref}</span>}
        </div>)}
        <button type="button" className="add-field" onClick={event => {
          const card = event.currentTarget.closest("article")!;
          update(draft => {
            const fields = draft.entities[index].fields;
            fields.push({ name: uniqueName("campo", fields), type: "string" });
          });
          requestAnimationFrame(() => Array.from(card.querySelectorAll<HTMLInputElement>('input[aria-label="Campo"]')).at(-1)?.select());
        }}><Icon name="add" />Adicionar campo</button>
      </article>)}
    </div>
    <Steps model={model} update={update} />
    </div>
  </>;
}
