/**
 * Tipos de las filas de la base, escritos a mano a partir de
 * `supabase/migrations/20261128000100_esquema.sql` (S-103) y
 * `20261128000200_belo_funciones.sql` (S-106). Sin `gen types`.
 *
 * Correspondencias:
 * - `bigint` (pesos enteros y micro-USDC) → `number`: PostgREST los devuelve
 *   como número JSON y los montos de la demo caben en un entero seguro.
 * - `numeric(14,4)` (tasas, spread) → `number`, como en el contrato de
 *   `src/belo/gateway.ts`. Las tasas solo se usan para mostrar y cotizar.
 * - `timestamptz` → `string` ISO 8601; `date` → `string` `AAAA-MM-DD`.
 * - `jsonb` → `Json`.
 *
 * Si el esquema cambia (migración nueva), este archivo cambia con él.
 */
import type { Categoria, MotivoExcepcion, Periodo } from "@/dominio/tipos";

export type Json = string | number | boolean | null | { [k: string]: Json | undefined } | Json[];

export type EstadoLlaveDb = "invitada" | "activa" | "congelada";
export type EstadoSwap = "cotizado" | "usado";
export type EstadoIntento =
  | "propuesto"
  | "bloqueado"
  | "en_excepcion"
  | "aprobado_excepcion"
  | "pagado"
  | "cancelado";
export type EstadoSolicitud = "pendiente" | "aprobada_una_vez" | "limite_subido" | "rechazada";
export type OrigenBorrador = "ia" | "plantilla";
export type EstadoConversacion = "esperando_monto" | "esperando_motivo";
export type ActorAuditoria = "persona" | "dueno" | "sistema" | "ia";

export type FilaEspacio = {
  dueno_id: string;
  creado_en: string;
  expira_en: string;
  ip_hash: string | null;
  reiniciado_en: string | null;
};

export type FilaDueno = {
  id: string;
  nombre: string;
  ciudad: string;
  pais: string;
};

export type FilaBeloSaldo = {
  dueno_id: string;
  moneda: "USDC";
  monto_micro: number;
  actualizado_en: string;
};

export type FilaBeloDeposito = {
  id: string;
  dueno_id: string;
  metodo: "ACH";
  monto_micro: number;
  descripcion: string;
  creado_en: string;
};

export type FilaLlave = {
  id: string;
  dueno_id: string;
  nombre: string;
  relacion: string;
  ciudad: string;
  estado: EstadoLlaveDb;
  telegram_chat_id: number | null;
  periodo: Periodo;
  cupo_cop: number;
  tope_pago_cop: number;
  categorias: Categoria[];
  max_pagos_dia: number;
  nota_estado: string | null;
  creado_en: string;
};

export type FilaInvitacion = {
  id: string;
  dueno_id: string;
  llave_id: string;
  token_hash: string;
  expira_en: string;
  usada_en: string | null;
  creado_en: string;
};

/** S-166 (`20261128000900_verificaciones.sql`). Solo service_role. */
export type FilaVerificacionPago = {
  id: string;
  dueno_id: string;
  llave_id: string;
  intento_id: string;
  chat_id: number;
  /** sha256 del token en hex; el token en claro nunca se guarda. */
  token_hash: string;
  sufijo: string | null;
  telegram_message_id: number | null;
  expira_en: string;
  usado_en: string | null;
  en_uso_hasta: string | null;
  resultado: string | null;
  creado_en: string;
};

export type FilaBeloSwap = {
  id: string;
  dueno_id: string;
  llave_id: string;
  monto_cop: number;
  usdc_micro: number;
  tasa_referencia: number;
  tasa_aplicada: number;
  spread: number;
  fuente_tasa: string;
  creado_en: string;
  vence_en: string;
  estado: EstadoSwap;
};

export type FilaIntentoPago = {
  id: string;
  dueno_id: string;
  llave_id: string;
  /** Campos leídos del QR, nunca la imagen. */
  qr: Json;
  comercio_llave: string;
  comercio_nombre: string;
  comercio_ciudad: string;
  mcc: string;
  categoria: Categoria;
  monto_cop: number;
  qr_trxid: string | null;
  decision: Json;
  swap_id: string | null;
  estado: EstadoIntento;
  texto_persona: string | null;
  telegram_message_id: number | null;
  creado_en: string;
  /** S-145 (`20261128000700_esperas.sql`): recordatorio reclamado por el barrido de esperas. */
  recordado_en: string | null;
  /** S-145: el barrido canceló el intento por falta de respuesta. */
  cerrado_por_espera_en: string | null;
};

export type FilaBeloPago = {
  id: string;
  dueno_id: string;
  llave_id: string;
  intento_id: string;
  swap_id: string;
  comercio_llave: string;
  monto_cop: number;
  qr_trxid: string | null;
  creado_en: string;
};

export type FilaMovimiento = {
  id: string;
  dueno_id: string;
  llave_id: string;
  intento_id: string;
  clave_idempotencia: string;
  monto_cop: number;
  usdc_micro: number;
  tasa_aplicada: number;
  costo_conversion_cop: number;
  comercio_nombre: string;
  comercio_ciudad: string;
  categoria: Categoria;
  comercio_nuevo: boolean;
  excepcion_id: string | null;
  /** S-106: huella de la petición ({ swapId, comercioLlave, qrTrxid, montoCop }). */
  huella: Json | null;
  creado_en: string;
};

export type FilaSolicitudExcepcion = {
  id: string;
  dueno_id: string;
  llave_id: string;
  intento_id: string;
  motivos_bloqueo: MotivoExcepcion[];
  motivo_persona: string | null;
  borrador: Json;
  borrador_origen: OrigenBorrador;
  estado: EstadoSolicitud;
  resuelta_en: string | null;
  creado_en: string;
  /** S-145/S-146: aviso "el dueño todavía no responde" reclamado por el barrido. */
  aviso_espera_en: string | null;
};

export type FilaUsoIa = {
  dueno_id: string;
  llave_id: string;
  dia: string;
  llamadas: number;
};

export type FilaUsoIaDueno = {
  dueno_id: string;
  dia: string;
  llamadas: number;
};

export type FilaUsoIaGlobal = {
  dia: string;
  llamadas: number;
};

export type FilaTelegramUpdate = {
  update_id: number;
  recibido_en: string;
};

export type FilaConversacion = {
  chat_id: number;
  dueno_id: string;
  estado: EstadoConversacion;
  contexto: Json;
  expira_en: string;
  /** S-145: recordatorio reclamado por el barrido de esperas. */
  recordado_en: string | null;
  /** S-145: inicio de la espera; `fijar` lo reinicia en cada upsert. */
  creado_en: string;
};

export type FilaAuditoria = {
  id: string;
  dueno_id: string;
  llave_id: string | null;
  actor: ActorAuditoria;
  evento: string;
  datos: Json;
  creado_en: string;
};

/** Columnas con valor por defecto o que admiten null: opcionales al insertar. */
type Insercion<Fila, Opcionales extends keyof Fila> = Omit<Fila, Opcionales> &
  Partial<Pick<Fila, Opcionales>>;

type Tabla<Fila, Opcionales extends keyof Fila> = {
  Row: Fila;
  Insert: Insercion<Fila, Opcionales>;
  Update: Partial<Fila>;
  Relationships: [];
};

/** Forma que espera `createClient<BaseDatos>()` de `@supabase/supabase-js`. */
export type BaseDatos = {
  public: {
    Tables: {
      espacios: Tabla<FilaEspacio, "creado_en" | "ip_hash" | "reiniciado_en">;
      duenos: Tabla<FilaDueno, never>;
      belo_saldos: Tabla<FilaBeloSaldo, "monto_micro" | "actualizado_en">;
      belo_depositos: Tabla<FilaBeloDeposito, "id" | "creado_en">;
      llaves: Tabla<
        FilaLlave,
        "id" | "estado" | "telegram_chat_id" | "periodo" | "categorias" | "nota_estado" | "creado_en"
      >;
      invitaciones: Tabla<FilaInvitacion, "id" | "usada_en" | "creado_en">;
      verificaciones_pago: Tabla<
        FilaVerificacionPago,
        "id" | "sufijo" | "telegram_message_id" | "usado_en" | "en_uso_hasta" | "resultado" | "creado_en"
      >;
      belo_swaps: Tabla<FilaBeloSwap, "id" | "creado_en" | "estado">;
      intentos_pago: Tabla<
        FilaIntentoPago,
        | "id"
        | "qr_trxid"
        | "swap_id"
        | "estado"
        | "texto_persona"
        | "telegram_message_id"
        | "creado_en"
        | "recordado_en"
        | "cerrado_por_espera_en"
      >;
      belo_pagos: Tabla<FilaBeloPago, "id" | "qr_trxid" | "creado_en">;
      movimientos: Tabla<FilaMovimiento, "id" | "excepcion_id" | "huella" | "creado_en">;
      solicitudes_excepcion: Tabla<
        FilaSolicitudExcepcion,
        "id" | "motivo_persona" | "estado" | "resuelta_en" | "creado_en" | "aviso_espera_en"
      >;
      uso_ia: Tabla<FilaUsoIa, "llamadas">;
      uso_ia_dueno: Tabla<FilaUsoIaDueno, "llamadas">;
      uso_ia_global: Tabla<FilaUsoIaGlobal, "llamadas">;
      telegram_updates: Tabla<FilaTelegramUpdate, "recibido_en">;
      conversaciones: Tabla<FilaConversacion, "contexto" | "recordado_en" | "creado_en">;
      auditoria: Tabla<FilaAuditoria, "id" | "llave_id" | "datos" | "creado_en">;
    };
    Views: { [_ in never]: never };
    Functions: {
      /** S-110b (`20261128000400_limites_espacios.sql`). Solo service_role. */
      espacios_crear_limitado: {
        Args: {
          p_dueno_id: string;
          p_expira_en: string;
          p_ip_hash: string | null;
          p_limite_ip: number;
          p_limite_dia: number;
          p_desde_hora: string;
          p_desde_dia: string;
        };
        Returns: string;
      };
      /** S-106 (`20261128000200_belo_funciones.sql`). Solo service_role. */
      belo_ejecutar_pago: {
        Args: { p_intento: string; p_swap: string; p_clave: string };
        Returns: Json;
      };
      /** S-107 (`20261128000300_sembrar.sql`). Solo service_role. true si sembró. */
      sembrar_espacio: {
        Args: { p_dueno: string };
        Returns: boolean;
      };
      /** S-107, interna: como sembrar_espacio con "ahora" inyectado (pruebas). */
      sembrar_espacio_en: {
        Args: { p_dueno: string; p_ahora: string };
        Returns: boolean;
      };
      /** S-118 (`20261128000520_resolver_excepcion.sql`). Solo service_role. */
      belo_resolver_excepcion: {
        Args: {
          p_dueno: string;
          p_solicitud: string;
          p_accion: string;
          p_tope_visto?: number | null;
          p_cupo_visto?: number | null;
          p_tope_nuevo?: number | null;
          p_cupo_nuevo?: number | null;
          p_intento_final?: string | null;
        };
        Returns: Json;
      };
      /** S-107. Devuelve si conservó el vínculo de Gloria. */
      reiniciar_espacio: {
        Args: { p_dueno: string; p_mantener_vinculo?: boolean };
        Returns: boolean;
      };
      /** S-113 (`20261128000410_invitaciones.sql`). Solo service_role. */
      crear_invitacion: {
        Args: { p_dueno_id: string; p_llave_id: string; p_token_hash: string };
        Returns: string;
      };
      aceptar_invitacion: {
        Args: { p_token_hash: string; p_chat: number };
        Returns: Json;
      };
      /** S-124 (`20261128000530_uso_ia.sql`). Solo service_role. Devuelve las llamadas del día. */
      uso_ia_consumir: {
        Args: { p_dueno_id: string; p_llave_id: string; p_dia: string; p_tope: number };
        Returns: number;
      };
      /** S-137 (`20261128000600_topes_ia_reinicio.sql`). Solo service_role. */
      uso_ia_consumir_v2: {
        Args: {
          p_dueno_id: string;
          p_llave_id: string;
          p_dia: string;
          p_tope_llave: number;
          p_tope_dueno: number;
          p_tope_global: number;
        };
        Returns: "OK" | "TOPE_LLAVE" | "TOPE_DUENO" | "TOPE_GLOBAL";
      };
      /** S-137. Solo service_role. true si marcó el reinicio; false si fue demasiado pronto. */
      espacios_marcar_reinicio: {
        Args: { p_dueno_id: string; p_min_segundos: number };
        Returns: boolean;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
