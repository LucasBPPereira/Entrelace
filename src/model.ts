export type Value = string | number | boolean | null;
export type Row = Record<string, Value>;
export const fieldTypeLabels = {
  string: "Texto",
  integer: "Inteiro",
  number: "Número",
  boolean: "Booleano",
} as const;
export type FieldType = keyof typeof fieldTypeLabels;
export type Field = { name: string; type?: FieldType; ref?: string; required?: boolean; unique?: boolean };
export type Position = { x: number; y: number };
export type Entity = { name: string; fields: Field[]; uniqueTogether?: string[]; position?: Position };
export type Step = { label: string; entity: string; values: Row };
export type Model = { name: string; entities: Entity[]; steps: Step[] };
export type Result = { error: string; errorField?: string; entity: string; id: Value };
export type Data = Map<string, Row[]>;

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
export const scalar = (value: unknown): value is Value => value === null || ["string", "number", "boolean"].includes(typeof value);
const validId = (value: unknown) => named(value) || Number.isSafeInteger(value);
const empty = (value: unknown) => value == null || value === "";
const matchesType = (value: Value, type: FieldType) => {
  if (type === "integer") return Number.isSafeInteger(value);
  if (type === "number") return Number.isFinite(value);
  return typeof value === type;
};

export function validate(input: unknown): Model {
  const model = input as Model;
  if (!object(model) || !named(model.name) || !Array.isArray(model.entities) ||
      !model.entities.length || !Array.isArray(model.steps)) {
    throw Error("Informe name, pelo menos uma entidade em entities e uma lista steps.");
  }
  const names = new Set<string>();
  for (const entity of model.entities) {
    if (!object(entity) || !named(entity.name) || names.has(entity.name) || !Array.isArray(entity.fields)) {
      throw Error("Cada entidade deve ter um name distinto e uma lista fields.");
    }
    names.add(entity.name);
    if (entity.position !== undefined && (!object(entity.position) ||
        ![entity.position.x, entity.position.y].every(value => typeof value === "number" && Number.isSafeInteger(value) && value >= 0))) {
      throw Error(`Posição inválida em ${entity.name}.`);
    }
    const fields = new Set(["id"]);
    for (const field of entity.fields) {
      if (!object(field) || !named(field.name) || fields.has(field.name) ||
          (Object.hasOwn(field, "ref") && !named(field.ref)) ||
          (["required", "unique"] as const).some(key => Object.hasOwn(field, key) && typeof field[key] !== "boolean")) {
        throw Error(`Campo inválido ou duplicado em ${entity.name}. O campo id já é incluído automaticamente.`);
      }
      if (field.type !== undefined && (typeof field.type !== "string" || !Object.hasOwn(fieldTypeLabels, field.type))) {
        throw Error(`Tipo de dado inválido em ${entity.name}.${field.name}.`);
      }
      fields.add(field.name);
    }
    if (Object.hasOwn(entity, "uniqueTogether") && (!Array.isArray(entity.uniqueTogether) ||
        entity.uniqueTogether.length < 2 || new Set(entity.uniqueTogether).size !== entity.uniqueTogether.length ||
        !entity.uniqueTogether.every(name => fields.has(name)))) {
      throw Error(`uniqueTogether inválido em ${entity.name}.`);
    }
  }
  for (const entity of model.entities) {
    for (const field of entity.fields) {
      if (field.ref && !names.has(field.ref)) throw Error(`${entity.name}.${field.name} referencia uma entidade inexistente.`);
    }
  }
  for (const step of model.steps) {
    if (!object(step) || !named(step.label) || !names.has(step.entity) || !object(step.values)) {
      throw Error("Cada etapa deve ter label, uma entity existente e um objeto values.");
    }
    const entity = model.entities.find(item => item.name === step.entity)!;
    const fields = new Set(["id", ...entity.fields.map(field => field.name)]);
    if (Object.entries(step.values).some(([key, value]) => !fields.has(key) || !scalar(value))) {
      throw Error(`Campo desconhecido ou valor não escalar na etapa: ${step.label}.`);
    }
  }
  return model;
}

export function simulate(model: Model, cursor: number) {
  const data: Data = new Map(model.entities.map(entity => [entity.name, []]));
  const results: Result[] = [];
  for (const step of model.steps.slice(0, cursor)) {
    const entity = model.entities.find(item => item.name === step.entity)!;
    const rows = data.get(entity.name)!;
    const values = step.values;
    const valueFor = (key: string) => Object.hasOwn(values, key) ? values[key] : null;
    const id = valueFor("id");
    let error = "";
    let errorField;
    if (!validId(id)) error = "Informe um id inteiro ou um texto não vazio.";
    else if (rows.some(row => row.id === id)) error = `O id ${id} já existe.`;
    for (const field of entity.fields) {
      if (error) break;
      const value = valueFor(field.name);
      if (empty(value)) {
        if (field.required) error = `O campo ${field.name} é obrigatório${field.ref ? ` (selecione um registro de ${field.ref})` : ""}.`;
      } else if (field.type && !matchesType(value, field.type)) {
        error = `O campo ${field.name} espera um valor do tipo ${fieldTypeLabels[field.type].toLowerCase()}.`;
      } else if (field.ref && !data.get(field.ref)!.some(row => row.id === value)) {
        error = `${field.name}: não existe um registro de ${field.ref} com id ${value}.`;
      } else if (field.unique && rows.some(row => row[field.name] === value)) {
        error = `O valor de ${field.name} já está vinculado a outro registro.`;
      }
      if (error) errorField = field.name;
    }
    const keys = entity.uniqueTogether;
    if (!error && keys?.every(key => !empty(valueFor(key))) &&
        rows.some(row => keys.every(key => row[key] === valueFor(key)))) {
      error = `Já existe um registro com a combinação ${keys.join(" + ")}.`;
    }
    if (!error) rows.push(Object.fromEntries(["id", ...entity.fields.map(field => field.name)].map(key => [key, valueFor(key)])));
    results.push({ error, errorField, entity: entity.name, id });
  }
  return { data, results };
}
