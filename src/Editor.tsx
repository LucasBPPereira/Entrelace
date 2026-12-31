import { useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { createJsonEditor } from "./json-editor";
import { mountVisualEditor } from "./visual-editor";
import { validate, type Model } from "./model";

type Props = {
  initial: Model | null;
  onApply: (model: Model) => void;
  onCancel: () => void;
};

export function Editor({ initial, onApply, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const highlight = useRef<HTMLPreElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const error = useRef<HTMLParagraphElement>(null);
  const source = useRef<ReturnType<typeof createJsonEditor> | null>(null);
  const draft = useRef<Model>({name: "Novo diagrama", entities: [], steps: []});
  const [mode, setMode] = useState<"visual" | "json">("visual");

  useLayoutEffect(() => {
    const modal = dialog.current!;
    if (initial) draft.current = structuredClone(initial);
    source.current = createJsonEditor(input.current!, highlight.current!, gutter.current!);
    mountVisualEditor(visual.current!, draft.current, error.current!);
    modal.showModal();
    return () => modal.close();
  }, [initial]);

  function report(failure: unknown) {
    error.current!.textContent = failure instanceof Error ? failure.message : String(failure);
  }

  function switchMode(next: typeof mode) {
    if (mode === next) return;
    try {
      if (next === "json") {
        source.current!.value = JSON.stringify(draft.current, null, 2);
      } else {
        const value = JSON.parse(source.current!.value);
        const blank = typeof value?.name === "string" && Array.isArray(value.entities) &&
          !value.entities.length && Array.isArray(value.steps) && !value.steps.length;
        draft.current = blank ? value : validate(value);
        mountVisualEditor(visual.current!, draft.current, error.current!);
      }
      report("");
      setMode(next);
    } catch (failure) { report(failure); }
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = event.currentTarget.querySelectorAll("button");
    const first = event.key === "Home" || (event.key !== "End" && event.target === tabs[1]);
    const target = tabs[first ? 0 : 1];
    target.focus();
    target.click();
  }

  async function attach(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (!/\.json$/i.test(file.name)) throw Error("Anexe um arquivo com extensão .json.");
      const model = validate(JSON.parse(await file.text()));
      if (!dialog.current) return;
      draft.current = model;
      source.current!.value = JSON.stringify(model, null, 2);
      mountVisualEditor(visual.current!, model, error.current!);
      report("");
    } catch (failure) { if (dialog.current) report(failure); }
  }

  return <dialog id="editor" ref={dialog} onCancel={onCancel}>
    <form id="model-form" onSubmit={event => {
      event.preventDefault();
      try {
        onApply(validate(mode === "json" ? JSON.parse(source.current!.value) : draft.current));
      } catch (failure) { report(failure); }
    }}>
      <h2 id="editor-title">{initial ? "Editar modelo" : "Novo diagrama"}</h2>
      <p>Defina as entidades e as relações. Depois, adicione as inserções que deseja simular.</p>
      <div className="editor-tools editor-tabs" role="tablist" aria-label="Modo de edição" onKeyDown={navigate}>
        {(["visual", "json"] as const).map(tab =>
          <button type="button" key={tab} id={tab + "-tab"} role="tab" aria-selected={mode === tab}
            tabIndex={mode === tab ? 0 : -1} aria-controls={tab + "-editor"} onClick={() => switchMode(tab)}>
            <span className={"tab-icon " + tab + "-icon"} aria-hidden="true">{tab === "json" ? "{ }" : ""}</span>
            {tab === "json" ? "JSON" : "Editor visual"}
          </button>)}
      </div>
      <div id="visual-editor" role="tabpanel" aria-labelledby="visual-tab" hidden={mode !== "visual"} ref={visual} />
      <div id="json-editor" role="tabpanel" aria-labelledby="json-tab" hidden={mode !== "json"}>
        <label htmlFor="source">Modelo e etapas (JSON)</label>
        <div className="code-editor">
          <div className="code-gutter"><div id="code-lines" ref={gutter} /></div>
          <div className="code-content">
            <pre id="code-highlight" aria-hidden="true" ref={highlight} />
            <textarea id="source" rows={17} wrap="off" spellCheck={false} autoCapitalize="off" autoComplete="off" ref={input} />
          </div>
        </div>
      </div>
      <div className="editor-tools">
      <label className="import-button">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m21 11-9.2 9.2a5.7 5.7 0 0 1-8-8l9.2-9.2a3.8 3.8 0 0 1 5.4 5.4l-9.2 9.2a1.9 1.9 0 0 1-2.7-2.7l8.5-8.5"/>
        </svg>
        Anexar modelo (.json)
        <input id="import" type="file" accept=".json,application/json" onChange={attach} />
      </label>
    </div>

      <p id="error" role="alert" ref={error} />
      <div className="controls">
        <button type="button" id="cancel" onClick={onCancel}>Cancelar</button>
        <button className="primary">Aplicar modelo</button>
      </div>
    </form>
  </dialog>;
}
