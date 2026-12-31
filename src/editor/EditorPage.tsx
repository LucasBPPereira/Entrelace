"use client";

import { useEffect, useState } from "react";
import { jsonFiles, localRepository, sessionDraft } from "../adapters/browser";
import { example } from "../data/meeting-example";
import { Editor } from "./Editor";
import "./editor.css";

export function EditorPage({ mode }: { mode: "novo" | "editar" }) {
  const [entry, setEntry] = useState<Awaited<ReturnType<typeof localRepository.load>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (mode === "novo") return;
    localRepository.load().then(setEntry).catch(() => setFailed(true));
  }, [mode]);
  if (failed) return <main role="alert">Não foi possível abrir o modelo salvo. <a href="/">Voltar</a></main>;
  if (mode === "editar" && entry === undefined) return <main>Carregando modelo…</main>;
  const id = mode === "editar" ? entry?.id ?? "original" : undefined;
  return <Editor key={mode} modelId={id} store={sessionDraft(mode, id)} files={jsonFiles}
    repository={localRepository} fallback={entry?.model ?? example} />;
}
