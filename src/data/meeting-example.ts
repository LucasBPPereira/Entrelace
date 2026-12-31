import type { Model } from "../model";

export const example: Model = {
  name: "Agendamento de reuniões",
  entities: [
    { name: "Pessoa", fields: [{ name: "nome", required: true }] },
    { name: "Anfitrião", fields: [{ name: "pessoa_id", ref: "Pessoa", required: true, unique: true }] },
    { name: "Reunião", fields: [{ name: "titulo", required: true }, { name: "anfitriao_id", ref: "Anfitrião", required: true }, { name: "local_id", ref: "Local", required: true }] },
    { name: "Local", fields: [{ name: "nome", required: true }] },
    { name: "Convidado", fields: [{ name: "pessoa_id", ref: "Pessoa", required: true }, { name: "reuniao_id", ref: "Reunião", required: true }], uniqueTogether: ["pessoa_id", "reuniao_id"] }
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
