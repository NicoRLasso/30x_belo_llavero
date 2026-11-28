/**
 * Único archivo que importa `@anthropic-ai/sdk`. Solo servidor: la llave sale
 * de `process.env` y nunca se loguea. Sin herramientas, sin imágenes.
 * Ante cualquier fallo devuelve null y el bot usa el respaldo sin IA.
 *
 * Nota: la spec pide `server-only`, pero ese paquete no está instalado y no se
 * puede añadir sin aprobación; la llave no es `NEXT_PUBLIC_*` y el SDK se
 * niega a correr en navegadores.
 */
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';

export const TIMEOUT_MS = 4000;
export const MAX_TOKENS = 100;
const MAX_CARACTERES = 500;

let cache: { llave: string; cliente: Anthropic } | null = null;

function clienteDe(llave: string): Anthropic {
  if (cache?.llave !== llave) {
    cache = { llave, cliente: new Anthropic({ apiKey: llave, maxRetries: 0 }) };
  }
  return cache.cliente;
}

/**
 * Deja un texto externo listo para ir como dato: sin caracteres de control,
 * saltos de línea Unicode ni marcas bidi, sin `<` ni `>` (para que no pueda
 * cerrar la etiqueta que lo delimita) y recortado a 500 caracteres.
 */
export function limpiarEntrada(texto: string): string {
  const limpio = texto
    .replace(/[\p{Cc}\u2028\u2029\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(limpio).slice(0, MAX_CARACTERES).join('');
}

function tipoDeError(err: unknown): string {
  if (err instanceof Error) return err.name || err.constructor.name;
  return 'desconocido';
}

/**
 * Parámetros opcionales de la petición que dependen del modelo. Haiku 5.5
 * acepta `thinking: disabled`; Sonnet 5.5 lo rechaza con 400 y pide
 * `between_tools` (verificado contra la API real, S-140).
 */
export interface OpcionesPeticion {
  thinking: 'disabled' | 'between_tools';
}

export const OPCIONES_POR_DEFECTO: OpcionesPeticion = { thinking: 'disabled' };

export async function consultarModelo<S extends z.ZodType>(p: {
  esquema: S;
  sistema: string;
  usuario: string;
  /** Qué variable de entorno da el modelo; por defecto el rápido. */
  modelo?: 'rapido' | 'redaccion';
  maxTokens?: number;
  timeoutMs?: number;
  /** Parámetros que acepta el modelo elegido; por defecto los del modelo rápido. */
  opciones?: OpcionesPeticion;
  /** Solo diagnóstico (scripts): recibe el error crudo del SDK. En producción no se pasa. */
  alFallar?: (err: unknown) => void;
}): Promise<z.infer<S> | null> {
  const llave = process.env.ANTHROPIC_API_KEY;
  const modelo =
    p.modelo === 'redaccion' ? process.env.ANTHROPIC_MODELO_REDACCION : process.env.ANTHROPIC_MODELO_RAPIDO;
  if (!llave || !modelo) {
    console.warn('[ia] sin configuración de Claude (llave o modelo); se usa el respaldo sin IA');
    return null;
  }
  try {
    const respuesta = await clienteDe(llave).messages.parse(
      {
        model: modelo,
        max_tokens: p.maxTokens ?? MAX_TOKENS,
        system: p.sistema,
        messages: [{ role: 'user', content: p.usuario }],
        output_config: { effort: 'low', format: zodOutputFormat(p.esquema) },
        thinking: { type: (p.opciones ?? OPCIONES_POR_DEFECTO).thinking },
      },
      { timeout: p.timeoutMs ?? TIMEOUT_MS, maxRetries: 0 },
    );
    // Se vuelve a validar por nuestra cuenta: la salida del modelo es entrada externa.
    const validada = p.esquema.safeParse(respuesta.parsed_output);
    if (!validada.success) {
      console.warn('[ia] salida que no valida contra el esquema');
      return null;
    }
    return validada.data;
  } catch (err) {
    p.alFallar?.(err);
    console.warn(`[ia] fallo al consultar el modelo: ${tipoDeError(err)}`);
    return null;
  }
}
