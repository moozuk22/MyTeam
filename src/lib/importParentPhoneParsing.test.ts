import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, it, expect } from "vitest";
import { normalizePhone, isValidPhone } from "./phone";
import { parseAttendanceStartDate } from "./attendanceStartDate";

const source = readFileSync("src/app/api/admin/members/import-sheets/route.ts", "utf8");
const parserSource = source.slice(source.indexOf("const NAME_CANDIDATES"), source.indexOf("async function fetchSheetValues"));
const compiled = ts.transpile(parserSource, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS });
const parse = new Function("exports", "normalizePhone", "isValidPhone", "parseAttendanceStartDate", `${compiled}; return parseSheetRows;`)({}, normalizePhone, isValidPhone, parseAttendanceStartDate);

describe("Sheets parent phone columns", () => {
  it.each(["Телефон на родител", "Телефон родител", "Parent phone", "parent_phone", "ТЕЛЕФОН НА РОДИТЕЛ", "телефон на родител", "ТеЛеФоН На РоДиТеЛ", "PARENT PHONE", "Телефон\nна родител", "Телефон  на  родител", "Телефон на родител:"])("recognizes %s independently of column order", (header) => {
    const result = parse([[header, "Роден", "Име, фамилия"], ["0888123456", "05.11.2014", "Иван Петров"]]);
    expect(result.rows[0]).toMatchObject({ parentPhone: "0888123456", fullName: "Иван Петров" });
  });
  it("reports missing columns separately from empty phone cells", () => {
    const missing = parse([["Име, фамилия", "Роден", "Телефон на играч"], ["Иван Петров", "", "0888123456"]]);
    expect(missing.phoneColumn).toBeNull();
    expect(missing.headers).toContain("Телефон на играч");
    const empty = parse([["Име, фамилия", "Роден", "Телефон на родител"], ["Иван Петров", "", ""]]);
    expect(empty.phoneColumn).toBe("Телефон на родител");
    expect(empty.rows[0].parentPhone).toBeNull();
  });
  it("keeps old sheets and blank phone cells valid", () => {
    expect(parse([["Име, фамилия", "Роден"], ["Иван Петров", ""]]).rows[0].parentPhone).toBeNull();
  });
  it("rejects malformed parent numbers before writes", () => {
    expect(parse([["Име, фамилия", "Роден", "Телефон на родител"], ["Иван Петров", "", "abc"]]).error).toContain("Невалиден телефон");
  });
});
