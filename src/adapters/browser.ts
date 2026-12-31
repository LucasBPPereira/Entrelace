import { validate } from "../model";
import type { DraftStore, ModelFiles, ModelRepository } from "../ports";

export function sessionDraft(mode: "novo" | "editar", id?: string): DraftStore {
  const suffix = id && id !== "original" ? ":" + id : "";
  const key = "entrelace-draft-" + mode + suffix;
  return {
    read: () => sessionStorage.getItem(key),
    write: text => sessionStorage.setItem(key, text),
    clear: () => sessionStorage.removeItem(key),
  };
}

const activeKey = "entrelace-active";
const prefix = "entrelace-diagram:";
const legacyKey = "entrelace-model-v1";

function modelKey(id: string) {
  return id === "original" ? legacyKey : prefix + id;
}

export const localRepository: ModelRepository = {
  async load(id = localStorage.getItem(activeKey) ?? "original") {
    const saved = localStorage.getItem(modelKey(id));
    return saved === null ? null : { id, model: validate(JSON.parse(saved)) };
  },
  async list() {
    const models = [];
    for (const key of Object.keys(localStorage)) {
      if (key !== legacyKey && !key.startsWith(prefix)) continue;
      const id = key === legacyKey ? "original" : key.slice(prefix.length);
      try {
        const model = validate(JSON.parse(localStorage.getItem(key)!));
        models.push({id, name: model.name});
      } catch { /* Um arquivo inválido não deve esconder os demais. */ }
    }
    return models.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  },
  async select(id) {
    localStorage.setItem(activeKey, id);
  },
  async save(model, id = crypto.randomUUID()) {
    localStorage.setItem(modelKey(id), JSON.stringify(model));
    return id;
  },
};

export const jsonFiles: ModelFiles = {
  async read(file) {
    if (!/\.json$/i.test(file.name)) throw Error("Anexe um arquivo com extensão .json.");
    return validate(JSON.parse(await file.text()));
  },
  download(content, extension) {
    const url = URL.createObjectURL(new Blob([content], { type: "application/" + extension }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-entrelace." + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
