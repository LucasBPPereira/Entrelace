import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Diagram } from "../Diagram";
import { createJsonEditor } from "../json-editor";
import { validate, type Data, type Model, type Position } from "../model";
import type { DraftStore, ModelFiles, ModelRepository } from "../ports";
import { VisualEditor, type Update } from "./VisualEditor";
import { Icon } from "./Icon";

type Props = {
  modelId?: string;
  fallback: Model;
  store: DraftStore;
  repository: ModelRepository;
  files: ModelFiles;
};

const noRecords: Data = new Map();
const blank: Model = { version: 2, name: "Novo diagrama", entities: [], steps: [] };

function parseDraft(text: string): Model {
  const value = JSON.parse(text);
  if (typeof value?.name === "string" && Array.isArray(value.entities) && !value.entities.length &&
      Array.isArray(value.steps) && !value.steps.length) return { ...value, version: 2 };
  return validate(value);
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function Editor({ modelId, fallback, store, repository, files }: Props) {
  const editing = modelId !== undefined;
  const savedId = useRef(modelId);
  const router = useRouter();
  const [model, setModel] = useState(blank);
  const current = useRef(model);
  const [mode, setMode] = useState<"visual" | "json">("visual");
  const [status, setStatus] = useState("Carregando…");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const highlight = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const source = useRef<ReturnType<typeof createJsonEditor> | null>(null);

  const persist = useCallback((text: string) => {
    try {
      store.write(text);
      setStatus("Rascunho salvo nesta aba");
    } catch {
      setStatus("Rascunho apenas em memória");
    }
  }, [store]);

  const replace = useCallback((next: Model) => {
    current.current = next;
    setModel(next);
    setError("");
  }, []);

  const update = useCallback<Update>(change => {
    const next = structuredClone(current.current);
    change(next);
    replace(next);
    persist(JSON.stringify(next));
  }, [persist, replace]);

  useEffect(() => {
    let active = true;
    const editor = createJsonEditor(input.current!, highlight.current!, gutter.current!, text => {
      persist(text);
      try { replace(parseDraft(text)); }
      catch (failure) { setError(message(failure)); }
    });
    source.current = editor;
    async function load() {
      let text: string | null = null;
      try { text = store.read(); } catch { /* A edição ainda funciona sem armazenamento. */ }
      if (text !== null) {
        editor.value = text;
        try { replace(parseDraft(text)); }
        catch (failure) {
          setMode("json");
          setError(message(failure));
        }
        setStatus("Rascunho recuperado");
      } else {
        const initial = editing ? fallback : blank;
        if (!active) return;
        replace(initial);
        setStatus("Salvamento automático nesta aba");
      }
      setReady(true);
    }
    load().catch(() => {
      if (active) setError("Não foi possível abrir o modelo salvo.");
    });
    return () => { active = false; };
  }, [editing, fallback, repository, store, persist, replace]);

  function switchMode(next: typeof mode) {
    if (mode === next) return;
    try {
      if (next === "json") source.current!.value = JSON.stringify(current.current, null, 2);
      else replace(parseDraft(source.current!.value));
      setMode(next);
      setError("");
    } catch (failure) { setError(message(failure)); }
  }

  function readModel() {
    const value = mode === "json" ? JSON.parse(source.current!.value) : current.current;
    if (Array.isArray(value?.entities) && !value.entities.length) throw Error("Adicione pelo menos uma entidade.");
    return validate(value);
  }

  function leave() {
    try { store.clear(); } catch { /* O armazenamento pode estar desativado. */ }
    router.replace("/");
  }

  async function save() {
    try {
      const next = readModel();
      setSaving(true);
      savedId.current = await repository.save(next, savedId.current);
      await repository.select(savedId.current);
      leave();
    } catch (failure) {
      setSaving(false);
      setError(message(failure));
    }
  }

  const move = useCallback((name: string, position: Position) => {
    update(draft => { draft.entities.find(entity => entity.name === name)!.position = position; });
  }, [update]);

  function select(name: string) {
    setSelected(name);
    const card = Array.from(document.querySelectorAll<HTMLElement>("[data-entity]"))
      .find(item => item.dataset.entity === name);
    card?.scrollIntoView({block: "nearest"});
    card?.querySelector("input")?.focus({preventScroll:true});
  }

  const title = editing ? "Editar modelo" : "Novo diagrama";
  return <div className="studio">
    <header>
      <div className="breadcrumbs">
        <Link href="/" className="brand"><span className="logo">◇</span> Entrelace</Link>
        <Link href="/">Modelos</Link><span>›</span><strong>{model.name || title}</strong>
      </div>
      <div className="header-actions">
        <button id="export" disabled={!ready} onClick={() => {
          try { files.download(readModel()); } catch (failure) { setError(message(failure)); }
        }}>Exportar modelo</button>
        <Link className="action" href="/editar" aria-current={editing ? "page" : undefined}>Editar modelo</Link>
        <Link className="action primary" href="/novo" aria-current={!editing ? "page" : undefined}>Novo diagrama</Link>
      </div>
    </header>
    <main className="studio-layout">
      <form id="model-form" onSubmit={event => { event.preventDefault(); void save(); }}
        onKeyDown={event => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "text") {
            event.preventDefault();
            event.target.blur();
          }
        }}>
        <div className="studio-scroll">
          <div className="section-head"><h1>{title}</h1>
            <button type="button" className="plain" aria-label="Fechar editor" disabled={saving} onClick={leave}><Icon name="close" /></button>
          </div>
          <p>Defina as entidades, campos e relações do seu diagrama.</p>
          <div className="mode-tabs" role="tablist" aria-label="Modo de edição" onKeyDown={event => {
            if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
            event.preventDefault();
            const first = event.key === "Home" || (event.key !== "End" && mode === "json");
            const next = first ? "visual" : "json";
            switchMode(next);
            document.getElementById(next + "-tab")?.focus();
          }}>
            {(["visual","json"] as const).map(tab =>
              <button type="button" key={tab} id={tab + "-tab"} role="tab" aria-selected={mode === tab}
                disabled={!ready} tabIndex={mode === tab ? 0 : -1} aria-controls={tab + "-editor"} onClick={() => switchMode(tab)}>
                {tab === "visual" ? <Icon name="visual" /> : <span aria-hidden="true">{"{ }"}</span>}
                {tab === "json" ? "JSON" : "Editor visual"}
              </button>)}
          </div>
          <fieldset disabled={!ready || saving}>
            <div id="visual-editor" role="tabpanel" aria-labelledby="visual-tab" hidden={mode !== "visual"}>
              {mode === "visual" && <VisualEditor model={model} update={update} error={setError} />}
            </div>
            <div id="json-editor" role="tabpanel" aria-labelledby="json-tab" hidden={mode !== "json"}>
              <label htmlFor="source">Modelo e etapas (JSON)</label>
              <div className="code-editor">
                <div className="code-gutter"><div id="code-lines" ref={gutter} /></div>
                <div className="code-content">
                  <pre id="code-highlight" aria-hidden="true" ref={highlight} />
                  <textarea id="source" rows={20} wrap="off" spellCheck={false} autoCapitalize="off" autoComplete="off" ref={input} />
                </div>
              </div>
            </div>
            <label className="import-button">
              <Icon name="clip" />Anexar modelo (.json)
              <input id="import" type="file" accept=".json,application/json" onChange={async event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                try {
                  const imported = await files.read(file);
                  if (!input.current) return;
                  replace(imported);
                  source.current!.value = JSON.stringify(imported, null, 2);
                  persist(source.current!.value);
                } catch (failure) { setError(message(failure)); }
              }} />
            </label>
          </fieldset>
        </div>
        <footer>
          {error && <p id="error" role="alert">{error}</p>}
          <div className="studio-actions">
            <span role="status">{status}</span>
            <button type="button" id="cancel" disabled={saving} onClick={leave}>Cancelar</button>
            <button className="primary" disabled={!ready || saving}>{saving ? "Salvando…" : "Salvar alterações"}</button>
          </div>
        </footer>
      </form>
      <section className="canvas" aria-label="Prévia do diagrama">
        {model.entities.length ? <Diagram preview model={model} data={noRecords} selected={selected} animate={false}
          onSelect={select} onMove={mode === "visual" && !saving ? move : undefined} /> :
          <div className="empty-canvas"><Icon name="visual" /><h2>Prévia do diagrama</h2>
            <p>As entidades e suas relações aparecerão aqui.</p></div>}
      </section>
    </main>
  </div>;
}
