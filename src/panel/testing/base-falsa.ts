/**
 * Base en memoria para las pruebas de S-120: imita lo justo del cliente de
 * Supabase (`from().select/update/insert().eq()...`) y las funciones SQL de
 * invitaciones. Solo para pruebas; nada de producción la importa.
 */
type Fila = Record<string, unknown>;
type Resultado = { data: unknown; error: { code: string; message: string } | null };

export class BaseFalsa {
  tablas: Record<string, Fila[]> = { llaves: [], auditoria: [], invitaciones: [], movimientos: [] };
  /** Cuántas escrituras (update/insert) llegaron a cada tabla. */
  escrituras: Record<string, number> = {};

  from(tabla: string): Consulta {
    return new Consulta(this, tabla);
  }

  rpc(nombre: string, args: Record<string, unknown>): PromiseLike<Resultado> {
    if (nombre !== "crear_invitacion") {
      return Promise.resolve({ data: null, error: { code: "42883", message: "función desconocida" } });
    }
    const llave = this.tablas.llaves?.find((l) => l.id === args.p_llave_id && l.dueno_id === args.p_dueno_id);
    if (!llave) return Promise.resolve({ data: null, error: { code: "P0001", message: "LLAVE_AJENA" } });
    const inv = (this.tablas.invitaciones ??= []);
    for (const i of inv) if (i.llave_id === llave.id) i.vigente = false;
    inv.push({ llave_id: llave.id, token_hash: args.p_token_hash, vigente: true });
    return Promise.resolve({ data: new Date(Date.now() + 24 * 3600_000).toISOString(), error: null });
  }

  /** ¿Un token con este hash todavía serviría para vincular? */
  hashVigente(hash: string): boolean {
    return (this.tablas.invitaciones ?? []).some((i) => i.token_hash === hash && i.vigente === true);
  }
}

const COLUMNAS_LLAVES_OK = (f: Fila): boolean => {
  const cupo = Number(f.cupo_cop);
  const tope = Number(f.tope_pago_cop);
  return cupo > 0 && tope > 0 && tope <= cupo && Number(f.max_pagos_dia) > 0;
};

class Consulta implements PromiseLike<Resultado> {
  private modo: "select" | "update" | "insert" = "select";
  private filtros: Array<[string, unknown]> = [];
  private valores: Fila = {};
  private devuelve = true;
  private unica = false;

  constructor(
    private readonly base: BaseFalsa,
    private readonly tabla: string,
  ) {}

  select(): this {
    this.devuelve = true;
    return this;
  }
  update(valores: Fila): this {
    this.modo = "update";
    this.devuelve = false;
    this.valores = valores;
    return this;
  }
  insert(valores: Fila): this {
    this.modo = "insert";
    this.devuelve = false;
    this.valores = valores;
    return this;
  }
  eq(columna: string, valor: unknown): this {
    this.filtros.push([columna, valor]);
    return this;
  }
  gte(): this {
    return this;
  }
  order(): this {
    return this;
  }
  limit(): this {
    return this;
  }
  maybeSingle(): this {
    this.unica = true;
    return this;
  }

  private ejecutar(): Resultado {
    const filas = (this.base.tablas[this.tabla] ??= []);
    if (this.modo === "insert") {
      this.base.escrituras[this.tabla] = (this.base.escrituras[this.tabla] ?? 0) + 1;
      filas.push({ ...this.valores });
      return { data: null, error: null };
    }
    const coinciden = filas.filter((f) => this.filtros.every(([c, v]) => f[c] === v));
    if (this.modo === "update") {
      this.base.escrituras[this.tabla] = (this.base.escrituras[this.tabla] ?? 0) + 1;
      const copias = coinciden.map((f) => ({ ...f, ...this.valores }));
      if (this.tabla === "llaves" && !copias.every(COLUMNAS_LLAVES_OK)) {
        return { data: null, error: { code: "23514", message: "check" } };
      }
      coinciden.forEach((f, i) => Object.assign(f, copias[i]));
      return { data: this.devuelve ? coinciden.map((f) => ({ id: f.id })) : null, error: null };
    }
    const salida = coinciden.map((f) => ({ ...f }));
    return { data: this.unica ? (salida[0] ?? null) : salida, error: null };
  }

  then<R1 = Resultado, R2 = never>(
    ok?: ((v: Resultado) => R1 | PromiseLike<R1>) | null,
    fallo?: ((e: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve().then(() => this.ejecutar()).then(ok, fallo);
  }
}
