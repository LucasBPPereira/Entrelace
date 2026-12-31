import type { FieldType, Model } from "./model";

export const dialects = {
  mysql: "MySQL",
  postgres: "PostgreSQL",
  sqlserver: "SQL Server",
  oracle: "Oracle (PL/SQL)",
};
export type Dialect = keyof typeof dialects;

const types: Record<Dialect, Record<FieldType, string>> = {
  mysql: { string: "VARCHAR(255)", integer: "BIGINT", number: "DOUBLE", boolean: "BOOLEAN" },
  postgres: { string: "VARCHAR(255)", integer: "BIGINT", number: "DOUBLE PRECISION", boolean: "BOOLEAN" },
  sqlserver: { string: "NVARCHAR(255)", integer: "BIGINT", number: "FLOAT", boolean: "BIT" },
  oracle: { string: "VARCHAR2(255 CHAR)", integer: "NUMBER(19,0)", number: "NUMBER", boolean: "NUMBER(1)" },
};

function identifier(name: string, dialect: Dialect) {
  if (/[\x00-\x1f]/.test(name)) throw Error("Remova caracteres de controle dos nomes antes de exportar.");
  if (dialect === "mysql") return "`" + name.replaceAll("`", "``") + "`";
  if (dialect === "sqlserver") return "[" + name.replaceAll("]", "]]") + "]";
  if (dialect === "oracle" && name.includes('"')) throw Error("O Oracle não aceita aspas duplas nos nomes.");
  return '"' + name.replaceAll('"', '""') + '"';
}

export function generateSql(model: Model, dialect: Dialect): string {
  const quote = (name: string) => identifier(name, dialect);
  const tables: string[] = [];
  const references: string[] = [];

  for (const entity of model.entities) {
    const table = quote(entity.name);
    if (!entity.fields.length) throw Error(`Adicione atributos a ${entity.name} antes de gerar SQL.`);
    const columns = entity.fields.map(field => {
      const column = quote(field.name);
      let type = field.type;
      if (field.ref) {
        const target = model.entities.find(item => item.name === field.ref);
        const key = target?.fields.find(item => item.primary);
        if (!key) throw Error(`Defina uma chave primária em ${field.ref}.`);
        if (type && key.type && type !== key.type) {
          throw Error(`Use o mesmo tipo em ${entity.name}.${field.name} e ${field.ref}.${key.name}.`);
        }
        type ??= key.type;
        references.push(`ALTER TABLE ${table} ADD FOREIGN KEY (${column}) REFERENCES ${quote(field.ref)} (${quote(key.name)})`);
      }
      if (!type) throw Error(`Escolha o tipo de ${entity.name}.${field.name} antes de gerar SQL.`);
      const parts = [column, types[dialect][type]];
      if (field.required || field.primary) parts.push("NOT NULL");
      if (field.primary) parts.push("PRIMARY KEY");
      else if (field.unique) parts.push("UNIQUE");
      if (type === "boolean" && (dialect === "oracle" || dialect === "mysql")) {
        parts.push(`CHECK (${column} IN (0, 1))`);
      }
      return parts.join(" ");
    });
    if (entity.uniqueTogether) columns.push(`UNIQUE (${entity.uniqueTogether.map(quote).join(", ")})`);
    tables.push(`CREATE TABLE ${table} (\n  ${columns.join(",\n  ")}\n)`);
  }

  // Adiar as FKs permite referências circulares e qualquer ordem de criação.
  const statements = [...tables, ...references];
  if (dialect === "oracle") {
    const body = statements.map(sql => "  EXECUTE IMMEDIATE '" + sql.replaceAll("'", "''") + "';");
    return "BEGIN\n" + body.join("\n") + "\nEND;\n/\n";
  }
  return statements.join(";\n\n") + ";\n";
}
