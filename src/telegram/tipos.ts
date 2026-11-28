/**
 * Tipos y esquemas Zod de la Bot API de Telegram que usa Llavero
 * (técnico §3, Bot API 10.5). Solo los campos que el producto lee.
 */
import { z } from 'zod';

/** Sobre de toda respuesta de la Bot API. */
export const respuestaApiSchema = z.object({
  ok: z.boolean(),
  result: z.unknown().optional(),
  error_code: z.number().optional(),
  description: z.string().optional(),
  parameters: z.object({ retry_after: z.number().optional() }).optional(),
});

export const mensajeEnviadoSchema = z.object({ message_id: z.number().int() });

export const archivoSchema = z.object({
  file_path: z.string().min(1),
  file_size: z.number().int().optional(),
});

const usuarioSchema = z.object({
  id: z.number().int(),
  is_bot: z.boolean().optional(),
  first_name: z.string().optional(),
  username: z.string().optional(),
});

const fotoSchema = z.object({
  file_id: z.string(),
  file_unique_id: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  file_size: z.number().int().optional(),
});

const mensajeSchema = z.object({
  message_id: z.number().int(),
  date: z.number().int().optional(),
  chat: z.object({ id: z.number().int(), type: z.string().optional() }),
  from: usuarioSchema.optional(),
  text: z.string().optional(),
  /** Pie de foto o de documento (S-114: texto que acompaña al QR). */
  caption: z.string().optional(),
  photo: z.array(fotoSchema).optional(),
  document: z
    .object({
      file_id: z.string(),
      file_unique_id: z.string(),
      mime_type: z.string().optional(),
      file_size: z.number().int().optional(),
    })
    .optional(),
  /**
   * Tipos que el bot no lee (S-135). Solo se mira si están presentes; su contenido
   * no se valida ni se descarga (no hay getFile para voz ni audio).
   */
  voice: z.unknown().optional(),
  audio: z.unknown().optional(),
  video_note: z.unknown().optional(),
  sticker: z.unknown().optional(),
  animation: z.unknown().optional(),
});

const callbackSchema = z.object({
  id: z.string(),
  from: usuarioSchema,
  message: mensajeSchema.optional(),
  data: z.string().optional(),
});

/** Update entrante (lo valida S-112 en el webhook). */
export const updateSchema = z.object({
  update_id: z.number().int(),
  message: mensajeSchema.optional(),
  callback_query: callbackSchema.optional(),
});

export type Update = z.infer<typeof updateSchema>;
export type Mensaje = z.infer<typeof mensajeSchema>;
export type CallbackQuery = z.infer<typeof callbackSchema>;
