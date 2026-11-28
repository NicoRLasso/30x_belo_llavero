import { formatoUsdc } from "@/dominio/dinero";
import { fechaCorta } from "./fechas";

interface Props {
  saldoMicro: number;
  deposito: { metodo: string; montoMicro: number; creadoEn: string } | null;
  dueno: { nombre: string; ciudad: string; pais: string };
}

/** "1.250,00 USDC" -> "1.250 USDC" (el depósito se lee mejor sin centavos si son cero). */
function usdcCorto(micro: number): string {
  return formatoUsdc(micro).replace(",00 ", " ");
}

export function TarjetaSaldo({ saldoMicro, deposito, dueno }: Props) {
  return (
    <section
      aria-labelledby="titulo-saldo"
      className="rounded-3xl bg-teal-900 p-6 text-teal-50 shadow-sm"
    >
      <p className="text-xs text-teal-200">{`${dueno.nombre} · ${dueno.ciudad}, ${dueno.pais}`}</p>
      <h2 id="titulo-saldo" className="mt-3 text-sm font-medium text-teal-100">
        Tus dólares digitales
      </h2>
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{formatoUsdc(saldoMicro)}</p>
      {deposito ? (
        <p className="mt-4 border-t border-teal-700 pt-3 text-xs text-teal-200">
          {`Depósito por ${deposito.metodo} · ${usdcCorto(deposito.montoMicro)} · ${fechaCorta(deposito.creadoEn)} (simulado)`}
        </p>
      ) : (
        <p className="mt-4 border-t border-teal-700 pt-3 text-xs text-teal-200">Aún no hay depósitos.</p>
      )}
    </section>
  );
}
