import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(process.cwd(), "src");

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) return archivos(ruta);
    return /\.(ts|tsx)$/.test(nombre) && !/\.test\.ts$/.test(nombre) ? [ruta] : [];
  });
}

function importaciones(codigo: string): string[] {
  return [...codigo.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1] ?? "");
}

const TODOS = archivos(RAIZ).map((ruta) => ({ ruta, codigo: readFileSync(ruta, "utf8") }));
const DE_CLIENTE = TODOS.filter((a) => /^\s*["']use client["']/.test(a.codigo));

const PROHIBIDOS_EN_CLIENTE = [
  "server-only",
  "@/datos/",
  "@/auth/servidor",
  "@/vinculacion/",
  "@/telegram/",
  "@/ia/",
  "@/belo/",
  "@/pagos/",
  "@/demo/",
  "@/espacios/",
  "@/panel/reglas",
  "@/panel/guardia",
];

describe("componentes de cliente (S-120)", () => {
  it("hay componentes de cliente que revisar", () => {
    const nombres = DE_CLIENTE.map((a) => a.ruta);
    for (const esperado of ["FormReglas", "BotonCongelar", "Invitacion", "AbrirComoGloria"]) {
      expect(nombres.some((n) => n.includes(esperado))).toBe(true);
    }
  });

  it("ningún componente de cliente importa módulos de servidor ni la llave secreta", () => {
    for (const { ruta, codigo } of DE_CLIENTE) {
      for (const origen of importaciones(codigo)) {
        for (const p of PROHIBIDOS_EN_CLIENTE) {
          expect(origen.startsWith(p), `${ruta} importa ${origen}`).toBe(false);
        }
      }
      expect(codigo, ruta).not.toMatch(/SUPABASE_SECRET_KEY|process\.env/);
    }
  });

  it("ningún archivo de la interfaz del panel usa dangerouslySetInnerHTML", () => {
    for (const { ruta, codigo } of TODOS) {
      if (ruta.includes("/componentes/") || ruta.includes("/app/panel/")) {
        expect(codigo, ruta).not.toContain("dangerouslySetInnerHTML");
      }
    }
  });

  it("el único camino de escritura de reglas no lo importan el bot ni la IA", () => {
    for (const { ruta, codigo } of TODOS) {
      if (ruta.includes("/src/telegram/") || ruta.includes("/src/ia/")) {
        for (const origen of importaciones(codigo)) {
          expect(origen.startsWith("@/panel/"), `${ruta} importa ${origen}`).toBe(false);
        }
      }
    }
  });
});
