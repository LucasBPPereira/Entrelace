import { useRef, useState } from "react";
import type { Model } from "./model";
import type { ModelFiles } from "./ports";
import { dialects, generateSql, type Dialect } from "./sql";

type Format = "json" | Dialect;

export function ExportModel({ read, files, disabled }: {
  read: () => Model;
  files: ModelFiles;
  disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [model, setModel] = useState<Model>();
  const [format, setFormat] = useState<Format>("json");
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [copying, setCopying] = useState(false);
  const extension = format === "json" ? "json" : "sql";
  let content = "";
  let failure = error;
  if (model) {
    try {
      content = format === "json" ? JSON.stringify(model, null, 2) : generateSql(model, format);
    } catch (reason) { failure = String(reason instanceof Error ? reason.message : reason); }
  }

  function open() {
    setFeedback("");
    setError("");
    try {
      setModel(read());
    } catch (reason) {
      setModel(undefined);
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    dialog.current!.showModal();
  }

  async function copy() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(content);
      setFeedback("Copiado!");
    } catch {
      dialog.current?.querySelector("textarea")?.select();
      setFeedback("Texto selecionado. Use Ctrl+C para copiar.");
    } finally {
      setCopying(false);
    }
  }

  return <>
    <button id="export" disabled={disabled} onClick={open}>Exportar modelo</button>
    <dialog ref={dialog} className="export-dialog" aria-label="Exportar modelo">
      <div className="export-heading">
        <h2>Exportar modelo</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Fechar exportação">×</button>
      </div>
      <label>Formato
        <select value={format} disabled={copying} onChange={event => {
          setFormat(event.target.value as Format);
          setFeedback("");
        }}>
          <option value="json">JSON</option>
          {Object.entries(dialects).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      {failure ? <p role="alert">{failure}</p> : <>
        {format !== "json" && <p>Estrutura das tabelas e relações, sem os dados da simulação.</p>}
        <textarea readOnly spellCheck={false} aria-label="Prévia da exportação" value={content} />
        <div className="export-actions">
          <button type="button" disabled={copying} className={feedback === "Copiado!" ? "copied" : ""}
            onClick={copy} aria-live="polite">{feedback === "Copiado!" ? "✓ Copiado!" : "Copiar " + extension.toUpperCase()}</button>
          <button type="button" onClick={() => files.download(content, extension)}>Baixar .{extension}</button>
        </div>
        {feedback && feedback !== "Copiado!" && <p role="status">{feedback}</p>}
      </>}
    </dialog>
  </>;
}
