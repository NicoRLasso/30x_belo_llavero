/**
 * Redacción del resumen de la solicitud de excepción con Claude (S-125).
 * El modelo solo redacta texto: no recibe saldos, llaves ni identificadores,
 * no tiene herramientas y no decide nada. Las opciones y todas las cifras las
 * pone el código; el texto se valida con `validarBorrador` (guardia.ts) antes
 * de mostrarse. Devuelve null ante cualquier fallo (el llamador usa la plantilla).
 */
import { formatoCop } from '@/dominio/dinero';
import type { Borrador, ContextoSolicitud } from '@/dominio/solicitud-excepcion';
import { consultarModelo, limpiarEntrada } from './cliente';
import { esquemaBorrador } from './esquemas';
import { subirLimiteAplica } from './guardia';
import { PROMPT_BORRADOR } from './prompts';

export const MAX_TOKENS_BORRADOR = 400;
export const TIMEOUT_BORRADOR_MS = 8000;

/** Mensaje de usuario: datos verificados en JSON; lo externo, limpio y marcado como no confiable. */
export function mensajeBorrador(ctx: ContextoSolicitud): string {
  const datos = {
    persona: limpiarEntrada(ctx.nombrePersona),
    dueno: limpiarEntrada(ctx.nombreDueno),
    comercio_no_confiable: limpiarEntrada(ctx.comercio),
    ciudad: limpiarEntrada(ctx.ciudad),
    categoria: ctx.categoria,
    monto: formatoCop(ctx.montoCop),
    motivos_de_bloqueo: ctx.motivos,
    tope_por_pago: formatoCop(ctx.topePagoCop),
    cupo_del_periodo: formatoCop(ctx.cupoCop),
    gastado_en_el_periodo: formatoCop(ctx.gastadoPeriodoCop),
    periodo: ctx.periodo,
    exceso: ctx.excesoCop > 0 ? formatoCop(ctx.excesoCop) : null,
    comercio_nuevo: ctx.comercioNuevo,
    subir_limite_aplica: subirLimiteAplica(ctx),
    motivo_persona_no_confiable:
      ctx.motivoPersona === null ? null : `<motivo>${limpiarEntrada(ctx.motivoPersona)}</motivo>`,
  };
  return JSON.stringify(datos);
}

export async function redactarBorrador(
  ctx: ContextoSolicitud,
  alFallar?: (err: unknown) => void,
): Promise<Borrador | null> {
  const r = await consultarModelo({
    esquema: esquemaBorrador,
    sistema: PROMPT_BORRADOR,
    usuario: mensajeBorrador(ctx),
    modelo: 'redaccion',
    maxTokens: MAX_TOKENS_BORRADOR,
    timeoutMs: TIMEOUT_BORRADOR_MS,
    // Sonnet 5.5 rechaza `thinking: disabled` (400); se apaga con `between_tools`.
    opciones: { thinking: 'between_tools' },
    alFallar,
  });
  if (!r) return null;
  return {
    resumen: r.resumen,
    opciones: { unaVez: r.opciones.una_vez, subirLimite: r.opciones.subir_limite, rechazar: r.opciones.rechazar },
  };
}
