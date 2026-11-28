import { z } from 'zod';
import type { Categoria } from '@/dominio/tipos';

/**
 * Esquemas de salida del modelo. Reglas (técnico §7 y barandas de la IA):
 * sin campos numéricos (los montos nunca vienen de la IA), solo enums y null,
 * `strictObject` para que un campo extra invalide la salida.
 */

export const INTENCIONES = [
  'consultar_cupo',
  'ver_pagos',
  'quiere_pagar',
  'pedir_excepcion',
  'ayuda',
  'fuera_de_alcance',
] as const;

export type Intencion = (typeof INTENCIONES)[number];

export const CATEGORIAS = [
  'mercado',
  'salud',
  'servicios',
  'transporte',
  'restaurantes',
  'licores',
  'apuestas',
  'otros',
  'sin_categoria',
] as const satisfies readonly Categoria[];

export const esquemaIntencion = z.strictObject({
  intencion: z.enum(INTENCIONES),
});

export const esquemaComparacion = z.strictObject({
  coincide: z.enum(['si', 'no', 'no_se_sabe']),
  categoria_mencionada: z.enum(CATEGORIAS).nullable(),
});
