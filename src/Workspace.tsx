import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Diagram } from "./Diagram";
import { Editor } from "./Editor";
import { simulate, type Model, type Position, type Row } from "./model";
import type { ModelFiles, ModelRepository } from "./ports";

type Props = {
  initialModel: Model;
  repository: ModelRepository;
  files: ModelFiles;
};

function Records({ model, selected, rows }: { model: Model; selected: string; rows: Row[] }) {
  const entity = model.entities.find(item => item.name === selected)!;
  const columns = ["id", ...entity.fields.map(field => field.name)];
  return <section className="panel records" id="records">
    <div className="panel-head"><div>
      <h2 id="record-title">Registros · {selected}</h2>
      <p id="record-description">{rows.length} no estado atual</p>
    </div></div>
    <div id="relations">
      {model.entities.flatMap(source => source.fields.filter(field =>
        field.ref && (source.name === selected || field.ref === selected)
      ).map(field => <div key={JSON.stringify([source.name, field.name])}>
        {field.ref}.id → {source.name}.{field.name} · {field.unique ? "1:1" : "1:N"} · referência {field.required ? "obrigatória" : "opcional"}
      </div>))}
    </div>
    <div id="rows">
      {!rows.length ? <p>Nenhum registro nesta etapa.</p> :
        <table>
          <thead><tr>{columns.map(name => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index}>
            {columns.map(name => <td key={name}>{String(row[name] ?? "—")}</td>)}
          </tr>)}</tbody>
        </table>}
    </div>
  </section>;
}

export function Workspace({ initialModel, repository, files }: Props) {
  const [model, setModel] = useState(initialModel);
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState(initialModel.entities[0].name);
  const [loading, setLoading] = useState(true);
  const writes = useRef(Promise.resolve());
  const [editing, setEditing] = useState<"new" | "edit" | null>(null);
  const [animate, setAnimate] = useState(false);
  const [warning, setWarning] = useState("");
  const steps = useRef<HTMLOListElement>(null);
  const { data, results } = useMemo(() => simulate(model, cursor), [model, cursor]);
  const last = results.at(-1);
  const complete = cursor === model.steps.length;

  useEffect(() => {
    let active = true;
    repository.load().then(restored => {
      if (!active || !restored) return;
      setModel(restored);
      setSelected(restored.entities[0].name);
    }).catch(() => {
      if (active) setWarning("Não foi possível recuperar o modelo salvo.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [repository]);

  useEffect(() => {
    const list = steps.current;
    if (!list) return;
    const item = list.children[cursor - 1];
    if (!item) {
      list.scrollTop = 0;
      return;
    }
    const bounds = item.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (bounds.top < view.top) list.scrollTop += bounds.top - view.top;
    else if (bounds.bottom > view.bottom) list.scrollTop += bounds.bottom - view.bottom;
  }, [cursor]);

  const save = useCallback((next: Model) => {
    setModel(next);
    setAnimate(false);
    // Gravações assíncronas devem terminar na mesma ordem das edições.
    writes.current = writes.current
      .then(() => repository.save(next))
      .then(() => setWarning(""))
      .catch(() => setWarning("Não foi possível salvar o modelo."));
  }, [repository]);

  const move = useCallback((name: string, position: Position) => {
    save({ ...model, entities: model.entities.map(entity =>
      entity.name === name ? { ...entity, position } : entity
    ) });
  }, [model, save]);

  const select = useCallback((name: string) => {
    setAnimate(false);
    setSelected(name);
  }, []);

  function go(next: number) {
    setAnimate(next > cursor);
    setSelected(model.steps[next - 1]?.entity ?? model.entities[0].name);
    setCursor(next);
  }

  if (loading) return <main role="status">Carregando modelo…</main>;

  let status = complete ? "Este modelo não tem etapas de simulação." : "Execute a primeira etapa para criar um registro.";
  if (last) {
    status = last.error
      ? `Bloqueada: ${last.error} Nenhum registro foi criado.`
      : `Registro ${last.id} inserido em ${last.entity}.${complete ? " Simulação concluída." : ""}`;
  }

  return <>
    <header>
      <div className="brand"><span className="logo" aria-hidden="true">◇</span> Entrelace</div>
      <div className="header-actions">
        <button id="export" title="Baixar o modelo atual em formato JSON" onClick={() => files.download(model)}>Exportar modelo</button>
        <button id="edit" onClick={() => setEditing("edit")}>Editar modelo</button>
        <button className="primary" id="new-model" onClick={() => setEditing("new")}>Novo diagrama</button>
      </div>
    </header>
    <main>
      <section className="intro">
        <p className="eyebrow">MODELO ATUAL</p>
        <h1 id="title">{model.name}</h1>
        <p>Visualize as relações e acompanhe o que muda em cada etapa.</p>
      </section>
      <div className="layout">
        <Diagram model={model} data={data} last={last} animate={animate} selected={selected}
          onSelect={select} onMove={move} onReset={() => {
            const next = structuredClone(model);
            for (const entity of next.entities) delete entity.position;
            save(next);
          }} />
        <section className="panel simulation">
          <div className="panel-head">
            <div><h2>Simulação</h2><p id="progress">{cursor} de {model.steps.length} etapas executadas</p></div>
            <button id="reset" disabled={!cursor} onClick={() => go(0)}>Reiniciar</button>
          </div>
          <ol id="steps" ref={steps}>
            {model.steps.map((step, index) => {
              const result = results[index];
              const state = result ? (result.error ? "failed" : "done") : (index === cursor ? "current" : "");
              const label = result ? (result.error ? "Bloqueada" : "Executada") : `Etapa ${index + 1}`;
              return <li key={index} className={state} aria-current={index === cursor ? "step" : undefined}>
                <span className="step-no" aria-label={label}>{result ? (result.error ? "!" : "✓") : index + 1}</span>
                <span>{step.label}</span>
              </li>;
            })}
          </ol>
          <div id="result" role="status" className={last?.error ? "failed" : ""}>{status} {warning}</div>
          <div className="controls">
            <button id="back" disabled={!cursor} onClick={() => go(cursor - 1)}>Voltar</button>
            <button className="primary" id="next" disabled={complete} onClick={() => go(cursor + 1)}>Executar próximo</button>
          </div>
        </section>
      </div>
      <Records model={model} selected={selected} rows={data.get(selected)!} />
    </main>
    {editing && <Editor files={files} initial={editing === "new" ? null : model} onCancel={() => setEditing(null)}
      onApply={next => {
        save(next);
        setSelected(next.entities[0].name);
        setCursor(0);
        setEditing(null);
      }} />}
  </>;
}
