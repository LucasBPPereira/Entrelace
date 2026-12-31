"use client";

import { jsonFiles, localRepository } from "../adapters/browser";
import { example } from "../data/meeting-example";
import { Workspace } from "../Workspace";

export default function Home() {
  return <Workspace initialModel={example} repository={localRepository} files={jsonFiles} />;
}
