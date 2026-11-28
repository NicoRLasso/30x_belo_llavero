/**
 * S-110a: cada `route.ts` bajo `src/app/api/panel` y `src/app/api/demo`, y
 * cada archivo con `'use server'` bajo `src/app/panel`, llama a `exigirDueno`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(__dirname, "..", "..");

function archivos(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}

/** `'use server'` como directiva (al inicio del archivo o de una función). */
function usaServer(codigo: string): boolean {
  return /(^|[\n{;])\s*["']use server["']/.test(codigo);
}

function llamaExigirDueno(codigo: string): boolean {
  return /\bexigirDueno\s*\(/.test(codigo);
}

function aRevisar(): string[] {
  const rutas = ["src/app/api/panel", "src/app/api/demo"].flatMap((d) =>
    archivos(join(RAIZ, d)).filter((f) => /[\\/]route\.tsx?$/.test(f)),
  );
  const acciones = archivos(join(RAIZ, "src/app/panel")).filter(
    (f) => /\.tsx?$/.test(f) && usaServer(readFileSync(f, "utf8")),
  );
  return [...rutas, ...acciones];
}

describe("cobertura de exigirDueno", () => {
  it("el detector reconoce directivas y llamadas", () => {
    expect(usaServer('"use server";\nexport async function a() {}')).toBe(true);
    expect(usaServer("export async function a() {\n  'use server';\n}")).toBe(true);
    expect(usaServer("// nada de directivas aquí")).toBe(false);
    expect(llamaExigirDueno("const { duenoId } = await exigirDueno();")).toBe(true);
    expect(llamaExigirDueno("import { exigirDueno } from '@/auth/servidor';")).toBe(false);
  });

  it("cada ruta y acción del panel y de la demo llama a exigirDueno", () => {
    const faltan = aRevisar()
      .filter((f) => !llamaExigirDueno(readFileSync(f, "utf8")))
      .map((f) => relative(RAIZ, f));
    expect(faltan).toEqual([]);
  });
});
