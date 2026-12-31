import type { Model } from "../model";

export const example: Model = {
  version: 2,
  name: "Agendamento de reuniões",
  entities: [
    { name: "Pessoa", fields: [{ name: "id", type: "integer", primary: true }, { name: "nome", type: "string", required: true }] },
    { name: "Anfitrião", fields: [{ name: "id", type: "integer", primary: true }, { name: "pessoa_id", type: "integer", ref: "Pessoa", required: true, unique: true }] },
    { name: "Reunião", fields: [{ name: "id", type: "integer", primary: true }, { name: "titulo", type: "string", required: true }, { name: "anfitriao_id", type: "integer", ref: "Anfitrião", required: true }, { name: "local_id", type: "integer", ref: "Local", required: true }] },
    { name: "Local", fields: [{ name: "id", type: "integer", primary: true }, { name: "nome", type: "string", required: true }] },
    { name: "Convidado", fields: [{ name: "id", type: "integer", primary: true }, { name: "pessoa_id", type: "integer", ref: "Pessoa", required: true }, { name: "reuniao_id", type: "integer", ref: "Reunião", required: true }], uniqueTogether: ["pessoa_id", "reuniao_id"] }
  ],
  steps: [
    { label: "Cadastrar Ana como pessoa", entity: "Pessoa", values: { id: 1, nome: "Ana" } },
    { label: "Tornar Ana anfitriã", entity: "Anfitrião", values: { id: 1, pessoa_id: 1 } },
    { label: "Tentar criar reunião sem local", entity: "Reunião", values: { id: 1, titulo: "Planejamento", anfitriao_id: 1 } },
    { label: "Cadastrar a Sala Ipê", entity: "Local", values: { id: 1, nome: "Sala Ipê" } },
    { label: "Criar reunião na Sala Ipê", entity: "Reunião", values: { id: 1, titulo: "Planejamento", anfitriao_id: 1, local_id: 1 } },
    { label: "Cadastrar Bruno como pessoa", entity: "Pessoa", values: { id: 2, nome: "Bruno" } },
    { label: "Convidar Bruno para a reunião", entity: "Convidado", values: { id: 1, pessoa_id: 2, reuniao_id: 1 } }
  ]
};
