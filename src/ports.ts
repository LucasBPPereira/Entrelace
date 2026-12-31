import type { Model } from "./model";

export interface DraftStore {
  read(): string | null;
  write(text: string): void;
  clear(): void;
}

export interface ModelRepository {
  load(id?: string): Promise<{ id: string; model: Model } | null>;
  list(): Promise<{ id: string; name: string }[]>;
  select(id: string): Promise<void>;
  save(model: Model, id?: string): Promise<string>;
}

export interface ModelFiles {
  read(file: { name: string; text(): Promise<string> }): Promise<Model>;
  download(content: string, extension: "json" | "sql"): void;
}
