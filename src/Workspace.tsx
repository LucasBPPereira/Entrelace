import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Diagram } from "./Diagram";
import Link from "next/link";
import { simulate, type Model, type Position, type Row } from "./model";
import type { ModelFiles, ModelRepository } from "./ports";

type Props = {
  initialModel: Model;
  repository: ModelRepository;
  files: ModelFiles;
};

function Records({ model, selected, rows }: { model: Model; selected: string; rows: Row[] }) {
  const entity = model.entities.find(item => item.name === selected)!;
  const columns = entity.fields.map(field => field.name);
  return <section className="panel records" id="records">
    <div className="panel-head"><div>
      <h2 id="record-title">Registros · {selected}</h2>
      <p id="record-description">{rows.length} no estado atual</p>
    </div></div>
    <div id="relations">
      {model.entities.flatMap(source => source.fields.filter(field =>
        field.ref && (source.name === selected || field.ref === selected)
      ).map(field => <div key={JSON.stringify([source.name, field.name])}>
        {field.ref}.{model.entities.find(item => item.name === field.ref)?.fields.find(item => item.primary)?.name} → {source.name}.{field.name} · {field.unique || field.primary ? "1:1" : "1:N"} · referência {field.required || field.primary ? "obrigatória" : "opcional"}
      </div>))}
    </div>
    <div id="rows">
      {!rows.length ? <p>Nenhum registro nesta etapa.</p> : !columns.length ? <p>Esta entidade não tem atributos.</p> :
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
  const [modelId, setModelId] = useState("original");
  const [models, setModels] = useState<{id: string; name: string}[]>([]);
  const [switching, setSwitching] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState(initialModel.entities[0].name);
  const [loading, setLoading] = useState(true);
  const writes = useRef(Promise.resolve());
  const [animate, setAnimate] = useState(false);
  const [warning, setWarning] = useState("");
  const steps = useRef<HTMLOListElement>(null);
  const { data, results } = useMemo(() => simulate(model, cursor), [model, cursor]);
  const last = results.at(-1);
  const complete = cursor === model.steps.length;

  useEffect(() => {
    let active = true;
    Promise.all([repository.load(), repository.list()]).then(([restored, list]) => {
      if (!active) return;
      setModels(list);
      if (!restored) return;
      setModelId(restored.id);
      setModel(restored.model);
      setSelected(restored.model.entities[0].name);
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
      .then(() => repository.save(next, modelId))
      .then(() => setWarning(""))
      .catch(() => setWarning("Não foi possível salvar o modelo."));
  }, [repository, modelId]);

  async function switchModel(id: string) {
    setSwitching(true);
    try {
      await writes.current;
      const entry = await repository.load(id);
      if (!entry && id !== "original") throw Error("Modelo indisponível");
      await repository.select(id);
      const next = entry?.model ?? initialModel;
      setModelId(id);
      setModel(next);
      setCursor(0);
      setAnimate(false);
      setSelected(next.entities[0].name);
      setWarning("");
    } catch {
      setWarning("Não foi possível abrir o diagrama.");
    } finally {
      setSwitching(false);
    }
  }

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
      : `Registro${last.key === null ? "" : " " + last.key} inserido em ${last.entity}.${complete ? " Simulação concluída." : ""}`;
  }

  return <>
    <header>
      <div className="brand"><span className="logo" aria-hidden="true">◇</span> Entrelace</div>
      <div className="header-actions">
        <button id="export" title="Baixar o modelo atual em formato JSON" onClick={() => files.download(model)}>Exportar modelo</button>
        <Link className="action" id="edit" href="/editar">Editar modelo</Link>
        <Link className="action primary" id="new-model" href="/novo">Novo diagrama</Link>
      </div>
    </header>
    <main>
      <section className="intro">
        <label className="model-picker">Meus diagramas
          <select value={modelId} disabled={switching} onChange={event => void switchModel(event.target.value)}>
            {!models.some(item => item.id === "original") && <option value="original">{initialModel.name} (exemplo)</option>}
            {models.map(item => <option key={item.id} value={item.id}>
              {item.name}{models.some(other => other.id !== item.id && other.name === item.name) ? " · " + item.id.slice(0, 6) : ""}
            </option>)}
          </select>
        </label>
        <h1 id="title">{model.name}</h1>
        <p>Visualize as relações e acompanhe o que muda em cada etapa.</p>
      </section>
      <div className="layout">
        <Diagram key={modelId} model={model} data={data} last={last} animate={animate} selected={selected}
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
  </>;
}
