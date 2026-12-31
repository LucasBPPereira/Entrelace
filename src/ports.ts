import type { Model } from "./model";

export interface DraftStore {
  read(): string | null;
  write(text: string): void;
  clear(): void;
}

export interface ModelRepository {
  load(): Promise<Model | null>;
  save(model: Model): Promise<void>;
}

export interface ModelFiles {
  read(file: { name: string; text(): Promise<string> }): Promise<Model>;
  download(model: Model): void;
}
