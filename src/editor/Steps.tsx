import { scalar, type Model, type Value } from "../model";
import type { Update } from "./VisualEditor";

function parseValue(text: string): Value {
  try {
    const value = JSON.parse(text);
    if (scalar(value)) return value;
  } catch { /* Texto sem aspas também é aceito. */ }
  return text;
}

export function Steps({model, update}: {model: Model; update: Update}) {
  function move(index: number, offset: number) {
    update(draft => {
      const [step] = draft.steps.splice(index, 1);
      draft.steps.splice(index + offset, 0, step);
    });
  }

  return <details className="step-editor">
    <summary>Etapas da simulação ({model.steps.length})</summary>
    <p>Use IDs de etapas anteriores nas referências. Para tratar um número como texto, use aspas.</p>
    {model.steps.map((step, index) => {
      const entity = model.entities.find(item => item.name === step.entity)!;
      return <article key={index}>
        <div className="step-controls">
          <strong>Etapa {index + 1}</strong>
          <button type="button" disabled={!index} onClick={() => move(index, -1)}>Subir</button>
          <button type="button" disabled={!model.steps[index + 1]} onClick={() => move(index, 1)}>Descer</button>
          <button type="button" onClick={() => update(draft => draft.steps.splice(index, 1))}>Excluir etapa</button>
        </div>
        <label>Descrição da etapa<input value={step.label} onChange={event => update(draft => {
          draft.steps[index].label = event.target.value;
        })} /></label>
        <label>Entidade<select aria-label="Entidade" value={step.entity} onChange={event => update(draft => {
          const item = draft.steps[index];
          if (item.label === "Inserir em " + item.entity) item.label = "Inserir em " + event.target.value;
          item.entity = event.target.value;
          const target = draft.entities.find(other => other.name === item.entity)!;
          const keys = new Set(["id", ...target.fields.map(field => field.name)]);
          item.values = Object.fromEntries(Object.entries(item.values).filter(([key]) => keys.has(key)));
        })}>
          {model.entities.map(item => <option key={item.name}>{item.name}</option>)}
        </select></label>
        {["id", ...entity.fields.map(field => field.name)].map(name =>
          <label key={name}>{name}<input
            ref={input => {
              if (input && input !== document.activeElement) {
                input.value = Object.hasOwn(step.values, name) ? JSON.stringify(step.values[name]) : "";
              }
            }}
            onChange={event => update(draft => {
              const target = draft.steps[index];
              const value = event.target.value;
              if (!value.trim()) delete target.values[name];
              else target.values = { ...target.values, [name]: parseValue(value) };
            })} /></label>)}
      </article>;
    })}
    <button type="button" disabled={!model.entities.length} onClick={() => update(draft => {
      const entity = draft.entities[0].name;
      draft.steps.push({entity, label: "Inserir em " + entity, values: {}});
    })}>Adicionar etapa</button>
  </details>;
}
