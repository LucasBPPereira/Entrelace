import { validate } from "../model";
import type { DraftStore, ModelFiles, ModelRepository } from "../ports";

export function sessionDraft(mode: "novo" | "editar"): DraftStore {
  const key = "entrelace-draft-" + mode;
  return {
    read: () => sessionStorage.getItem(key),
    write: text => sessionStorage.setItem(key, text),
    clear: () => sessionStorage.removeItem(key),
  };
}

const storageKey = "entrelace-model-v1";

export const localRepository: ModelRepository = {
  async load() {
    const saved = localStorage.getItem(storageKey);
    return saved === null ? null : validate(JSON.parse(saved));
  },
  async save(model) {
    localStorage.setItem(storageKey, JSON.stringify(model));
  },
};

export const jsonFiles: ModelFiles = {
  async read(file) {
    if (!/\.json$/i.test(file.name)) throw Error("Anexe um arquivo com extensão .json.");
    return validate(JSON.parse(await file.text()));
  },
  download(model) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(model, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-entrelace.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
