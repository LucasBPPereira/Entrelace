"use client";

import { useMemo } from "react";
import { jsonFiles, localRepository, sessionDraft } from "../adapters/browser";
import { example } from "../data/meeting-example";
import { Editor } from "./Editor";
import "./editor.css";

export function EditorPage({ mode }: { mode: "novo" | "editar" }) {
  const store = useMemo(() => sessionDraft(mode), [mode]);
  return <Editor key={mode} editing={mode === "editar"} store={store} files={jsonFiles}
    repository={localRepository} fallback={example} />;
}
