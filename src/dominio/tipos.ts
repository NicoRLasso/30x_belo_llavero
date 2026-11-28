export type Categoria =
  | "mercado"
  | "salud"
  | "servicios"
  | "transporte"
  | "restaurantes"
  | "licores"
  | "apuestas"
  | "otros"
  | "sin_categoria";

export type Periodo = "mensual" | "semanal";

export interface Reglas {
  periodo: Periodo;
  cupoCop: number;
  topePagoCop: number;
  categorias: Categoria[];
  maxPagosDia: number;
}

export interface EstadoLlave {
  estado: "invitada" | "activa" | "congelada";
  gastadoPeriodoCop: number;
  pagosHoy: number;
  comerciosPagados: string[]; // llaves de comercio
}

export interface PagoPropuesto {
  montoCop: number;
  categoria: Categoria;
  comercioLlave: string;
}

export type MotivoExcepcion =
  | "supera_tope"
  | "supera_cupo"
  | "categoria_no_permitida"
  | "sin_categoria"
  | "max_pagos_dia";

// `datos_invalidos` (corrección de seguridad M4): reglas o estado corruptos
// (NaN, undefined, negativos, no enteros...) bloquean en vez de dejar pasar.
export type MotivoBloqueo =
  | "llave_congelada"
  | "llave_no_activa"
  | "monto_invalido"
  | "datos_invalidos";

export type Aviso = "comercio_nuevo";

export type Decision =
  | { tipo: "permitido"; avisos: Aviso[]; cupoRestanteDespuesCop: number }
  | {
      tipo: "requiere_excepcion";
      motivos: MotivoExcepcion[];
      avisos: Aviso[];
      cupoRestanteCop: number;
    }
  | { tipo: "bloqueado"; motivos: MotivoBloqueo[] };
