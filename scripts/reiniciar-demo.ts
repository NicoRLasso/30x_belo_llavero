/**
 * `pnpm demo:reiniciar -- --espacio <uuid> [--mantener-vinculo]` (S-107):
 * devuelve UN espacio al estado inicial con la llave secreta. Exige el id y
 * nunca actúa sobre todos los espacios. Lo corre solo el orquestador.
 */
import { parseArgs } from "node:util";
import { z } from "zod";
import { reiniciarEspacio } from "../src/demo/espacio";

const Argumentos = z.object({
  espacio: z.uuid({ error: "--espacio debe ser el uuid del espacio" }),
  "mantener-vinculo": z.boolean().default(false),
});

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== "--"),
    options: {
      espacio: { type: "string" },
      "mantener-vinculo": { type: "boolean" },
    },
    strict: true,
  });
  const args = Argumentos.safeParse(values);
  if (!args.success) {
    console.error(args.error.issues.map((i) => i.message).join("; "));
    console.error("Uso: pnpm demo:reiniciar -- --espacio <uuid> [--mantener-vinculo]");
    process.exit(1);
  }
  const t0 = performance.now();
  const r = await reiniciarEspacio(args.data.espacio, { mantenerVinculo: args.data["mantener-vinculo"] });
  console.log(
    `Espacio ${args.data.espacio} reiniciado en ${Math.round(performance.now() - t0)} ms` +
      (r.vinculoConservado ? " (vínculo de Telegram conservado)." : "."),
  );
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : "Error al reiniciar el espacio.");
  process.exit(1);
});
