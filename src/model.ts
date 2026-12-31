export type Value = string | number | boolean | null;
export type Row = Record<string, Value>;
export const fieldTypeLabels = {
  string: "Texto",
  integer: "Inteiro",
  number: "Número",
  boolean: "Booleano",
} as const;
export type FieldType = keyof typeof fieldTypeLabels;
export type Field = { name: string; type?: FieldType; ref?: string; required?: boolean; unique?: boolean; primary?: boolean };
export type Position = { x: number; y: number };
export type Entity = { name: string; fields: Field[]; uniqueTogether?: string[]; position?: Position };
export type Step = { label: string; entity: string; values: Row };
export type Model = { version?: 2; name: string; entities: Entity[]; steps: Step[] };
export type Result = { error: string; errorField?: string; entity: string; key: Value };
export type Data = Map<string, Row[]>;

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const named = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
export const scalar = (value: unknown): value is Value => value === null || ["string", "number", "boolean"].includes(typeof value);
const empty = (value: unknown) => value == null || value === "";
const matchesType = (value: Value, type: FieldType) => {
  if (type === "integer") return Number.isSafeInteger(value);
  if (type === "number") return Number.isFinite(value);
  return typeof value === type;
};

export function validate(input: unknown): Model {
  const model = structuredClone(input) as Model;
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
    const fields = new Set<string>();
    for (const field of entity.fields) {
      if (!object(field) || !named(field.name) || fields.has(field.name) ||
          (Object.hasOwn(field, "ref") && !named(field.ref)) ||
          (["required", "unique", "primary"] as const).some(key => Object.hasOwn(field, key) && typeof field[key] !== "boolean")) {
        throw Error(`Campo inválido ou duplicado em ${entity.name}.`);
      }
      if (field.type !== undefined && (typeof field.type !== "string" || !Object.hasOwn(fieldTypeLabels, field.type))) {
        throw Error(`Tipo de dado inválido em ${entity.name}.${field.name}.`);
      }
      fields.add(field.name);
    }
    if (entity.fields.filter(field => field.primary).length > 1) {
      throw Error(`${entity.name} só pode ter uma chave primária.`);
    }
    // Modelos antigos guardavam valores do id sem declará-lo na lista de campos.
    if (model.version === undefined && !fields.has("id") && !entity.fields.some(field => field.primary) &&
        ((Array.isArray(entity.uniqueTogether) && entity.uniqueTogether.includes("id")) || model.steps.some(step => object(step) &&
          step.entity === entity.name && object(step.values) && Object.hasOwn(step.values, "id")))) {
      entity.fields.unshift({ name: "id", primary: true });
      fields.add("id");
    }
    if (Object.hasOwn(entity, "uniqueTogether") && (!Array.isArray(entity.uniqueTogether) ||
        entity.uniqueTogether.length < 2 || new Set(entity.uniqueTogether).size !== entity.uniqueTogether.length ||
        !entity.uniqueTogether.every(name => fields.has(name)))) {
      throw Error(`uniqueTogether inválido em ${entity.name}.`);
    }
  }
  for (const entity of model.entities) {
    for (const field of entity.fields) {
      if (!field.ref) continue;
      const target = model.entities.find(item => item.name === field.ref);
      if (!target) throw Error(`${entity.name}.${field.name} referencia uma entidade inexistente.`);
      if (!target.fields.some(item => item.primary)) {
        if (model.version === undefined && !target.fields.some(item => item.name === "id")) {
          target.fields.unshift({ name: "id", primary: true });
        } else {
          throw Error(`Defina a chave primária de ${target.name} para usar essa referência.`);
        }
      }
    }
  }
  for (const step of model.steps) {
    if (!object(step) || !named(step.label) || !names.has(step.entity) || !object(step.values)) {
      throw Error("Cada etapa deve ter label, uma entity existente e um objeto values.");
    }
    const entity = model.entities.find(item => item.name === step.entity)!;
    const fields = new Set(entity.fields.map(field => field.name));
    if (Object.entries(step.values).some(([key, value]) => !fields.has(key) || !scalar(value))) {
      throw Error(`Campo desconhecido ou valor não escalar na etapa: ${step.label}.`);
    }
  }
  model.version = 2;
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
    const primary = entity.fields.find(field => field.primary);
    const key = primary ? valueFor(primary.name) : null;
    let error = "";
    let errorField;
    for (const field of entity.fields) {
      if (error) break;
      const value = valueFor(field.name);
      if (empty(value)) {
        if (field.required || field.primary) error = `O campo ${field.name} é obrigatório${field.ref ? ` (selecione um registro de ${field.ref})` : ""}.`;
      } else if (field.type && !matchesType(value, field.type)) {
        error = `O campo ${field.name} espera um valor do tipo ${fieldTypeLabels[field.type].toLowerCase()}.`;
      } else if ((field.unique || field.primary) && rows.some(row => row[field.name] === value)) {
        error = `O valor de ${field.name} já está vinculado a outro registro.`;
      }
      if (!error && field.ref && !empty(value)) {
        const targetKey = model.entities.find(item => item.name === field.ref)?.fields.find(item => item.primary);
        if (!targetKey || !data.get(field.ref)?.some(row => row[targetKey.name] === value)) {
          error = `${field.name}: não existe um registro de ${field.ref} com a chave ${value}.`;
        }
      }
      if (error) errorField = field.name;
    }
    const keys = entity.uniqueTogether;
    if (!error && keys?.every(key => !empty(valueFor(key))) &&
        rows.some(row => keys.every(key => row[key] === valueFor(key)))) {
      error = `Já existe um registro com a combinação ${keys.join(" + ")}.`;
    }
    if (!error) rows.push(Object.fromEntries(entity.fields.map(field => [field.name, valueFor(field.name)])));
    results.push({ error, errorField, entity: entity.name, key });
  }
  return { data, results };
}
