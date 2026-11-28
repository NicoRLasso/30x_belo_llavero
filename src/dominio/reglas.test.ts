import { describe, expect, it } from "vitest";
import { evaluar } from "./reglas";
import type { Decision, EstadoLlave, PagoPropuesto, Reglas } from "./tipos";

const reglas: Reglas = {
  periodo: "mensual",
  cupoCop: 500_000,
  topePagoCop: 100_000,
  categorias: ["mercado", "salud", "transporte"],
  maxPagosDia: 3,
};
const estadoBase: EstadoLlave = {
  estado: "activa",
  gastadoPeriodoCop: 0,
  pagosHoy: 0,
  comerciosPagados: ["tienda-1"],
};
const pagoBase: PagoPropuesto = {
  montoCop: 35_000,
  categoria: "mercado",
  comercioLlave: "tienda-1",
};

interface Caso {
  nombre: string;
  estado?: Partial<EstadoLlave>;
  pago?: Partial<PagoPropuesto>;
  excepcion?: boolean;
  esperado: Decision;
}

const casos: Caso[] = [
  { nombre: "pago normal", esperado: { tipo: "permitido", avisos: [], cupoRestanteDespuesCop: 465_000 } },
  { nombre: "llave congelada", estado: { estado: "congelada" }, esperado: { tipo: "bloqueado", motivos: ["llave_congelada"] } },
  { nombre: "llave invitada", estado: { estado: "invitada" }, esperado: { tipo: "bloqueado", motivos: ["llave_no_activa"] } },
  { nombre: "monto 0", pago: { montoCop: 0 }, esperado: { tipo: "bloqueado", motivos: ["monto_invalido"] } },
  { nombre: "monto negativo", pago: { montoCop: -5 }, esperado: { tipo: "bloqueado", motivos: ["monto_invalido"] } },
  { nombre: "monto decimal", pago: { montoCop: 100.5 }, esperado: { tipo: "bloqueado", motivos: ["monto_invalido"] } },
  { nombre: "monto 12.110.001", pago: { montoCop: 12_110_001 }, esperado: { tipo: "bloqueado", motivos: ["monto_invalido"] } },
  { nombre: "exactamente en el tope", pago: { montoCop: 100_000 }, esperado: { tipo: "permitido", avisos: [], cupoRestanteDespuesCop: 400_000 } },
  { nombre: "tope + 1", pago: { montoCop: 100_001 }, esperado: { tipo: "requiere_excepcion", motivos: ["supera_tope"], avisos: [], cupoRestanteCop: 500_000 } },
  { nombre: "completa el cupo exacto", estado: { gastadoPeriodoCop: 465_000 }, esperado: { tipo: "permitido", avisos: [], cupoRestanteDespuesCop: 0 } },
  { nombre: "cupo + 1", estado: { gastadoPeriodoCop: 465_001 }, esperado: { tipo: "requiere_excepcion", motivos: ["supera_cupo"], avisos: [], cupoRestanteCop: 34_999 } },
  { nombre: "categoría no permitida", pago: { categoria: "licores" }, esperado: { tipo: "requiere_excepcion", motivos: ["categoria_no_permitida"], avisos: [], cupoRestanteCop: 500_000 } },
  { nombre: "sin categoría", pago: { categoria: "sin_categoria" }, esperado: { tipo: "requiere_excepcion", motivos: ["sin_categoria", "categoria_no_permitida"], avisos: [], cupoRestanteCop: 500_000 } },
  { nombre: "pagosHoy = maxPagosDia", estado: { pagosHoy: 3 }, esperado: { tipo: "requiere_excepcion", motivos: ["max_pagos_dia"], avisos: [], cupoRestanteCop: 500_000 } },
  { nombre: "pagosHoy = maxPagosDia - 1 pasa", estado: { pagosHoy: 2 }, esperado: { tipo: "permitido", avisos: [], cupoRestanteDespuesCop: 465_000 } },
  { nombre: "dos motivos en orden (categoría, tope)", pago: { categoria: "licores", montoCop: 150_000 }, esperado: { tipo: "requiere_excepcion", motivos: ["categoria_no_permitida", "supera_tope"], avisos: [], cupoRestanteCop: 500_000 } },
  { nombre: "todos los motivos en orden", estado: { gastadoPeriodoCop: 490_000, pagosHoy: 5 }, pago: { categoria: "sin_categoria", montoCop: 150_000 }, esperado: { tipo: "requiere_excepcion", motivos: ["sin_categoria", "categoria_no_permitida", "supera_tope", "supera_cupo", "max_pagos_dia"], avisos: [], cupoRestanteCop: 10_000 } },
  { nombre: "comercio nuevo solo", pago: { comercioLlave: "otra" }, esperado: { tipo: "permitido", avisos: ["comercio_nuevo"], cupoRestanteDespuesCop: 465_000 } },
  { nombre: "comercio nuevo con otro motivo", pago: { comercioLlave: "otra", montoCop: 100_001 }, esperado: { tipo: "requiere_excepcion", motivos: ["supera_tope"], avisos: ["comercio_nuevo"], cupoRestanteCop: 500_000 } },
  { nombre: "excepción aprobada supera tope y cupo", estado: { gastadoPeriodoCop: 450_000, pagosHoy: 9 }, pago: { montoCop: 200_000, categoria: "apuestas" }, excepcion: true, esperado: { tipo: "permitido", avisos: [], cupoRestanteDespuesCop: 0 } },
  { nombre: "excepción aprobada con llave congelada", estado: { estado: "congelada" }, excepcion: true, esperado: { tipo: "bloqueado", motivos: ["llave_congelada"] } },
  { nombre: "excepción aprobada con llave invitada", estado: { estado: "invitada" }, excepcion: true, esperado: { tipo: "bloqueado", motivos: ["llave_no_activa"] } },
  { nombre: "excepción aprobada con monto inválido", pago: { montoCop: 12_110_001 }, excepcion: true, esperado: { tipo: "bloqueado", motivos: ["monto_invalido"] } },
];

describe("evaluar con datos corruptos (M4)", () => {
  const malos: [string, unknown][] = [
    ["NaN", NaN],
    ["undefined", undefined],
    ["-1", -1],
    ["1.5", 1.5],
    ["Infinity", Infinity],
  ];
  const campos: [string, string][] = [
    ["reglas", "cupoCop"],
    ["reglas", "topePagoCop"],
    ["reglas", "maxPagosDia"],
    ["estado", "gastadoPeriodoCop"],
    ["estado", "pagosHoy"],
  ];
  const combos = campos.flatMap(([donde, campo]) =>
    malos.flatMap(([nombre, valor]) =>
      [false, true].map((exc) => ({ donde, campo, nombre, valor, exc })),
    ),
  );
  const esperado: Decision = { tipo: "bloqueado", motivos: ["datos_invalidos"] };

  it.each(combos)("$donde.$campo = $nombre (excepción $exc)", ({ donde, campo, valor, exc }) => {
    const r = (donde === "reglas" ? { ...reglas, [campo]: valor } : reglas) as Reglas;
    const e = (donde === "estado" ? { ...estadoBase, [campo]: valor } : estadoBase) as EstadoLlave;
    expect(evaluar(r, e, pagoBase, { excepcionAprobada: exc })).toEqual(esperado);
  });

  it.each([false, true])("maxPagosDia 0 (excepción %s)", (exc) => {
    expect(evaluar({ ...reglas, maxPagosDia: 0 }, estadoBase, pagoBase, { excepcionAprobada: exc })).toEqual(esperado);
  });

  it.each([false, true])("categorias ausente (excepción %s)", (exc) => {
    const r = { ...reglas, categorias: undefined } as unknown as Reglas;
    expect(evaluar(r, estadoBase, pagoBase, { excepcionAprobada: exc })).toEqual(esperado);
  });
});

describe("evaluar nunca lanza con argumentos absurdos", () => {
  const absurdos: [string, unknown][] = [
    ["null", null],
    ["undefined", undefined],
    ["número", 42],
    ["cadena", "hola"],
    ["arreglo", []],
  ];
  const bloqueo: Decision = { tipo: "bloqueado", motivos: ["datos_invalidos"] };
  const opcionesVariantes: [string, { excepcionAprobada?: boolean } | undefined][] = [
    ["true", { excepcionAprobada: true }],
    ["false", { excepcionAprobada: false }],
    ["ausente", undefined],
  ];
  const combos = ["reglas", "estado", "pago"].flatMap((arg) =>
    absurdos.flatMap(([nombre, valor]) =>
      opcionesVariantes.map(([on, opciones]) => ({ arg, nombre, valor, on, opciones })),
    ),
  );

  it.each(combos)("$arg = $nombre, excepción $on", ({ arg, valor, opciones }) => {
    const args = { reglas: reglas as unknown, estado: estadoBase as unknown, pago: pagoBase as unknown };
    (args as Record<string, unknown>)[arg] = valor;
    const r = evaluar(args.reglas as Reglas, args.estado as EstadoLlave, args.pago as PagoPropuesto, opciones);
    expect(r).toEqual(bloqueo);
  });

  it("opciones null", () => {
    const r = evaluar(reglas, estadoBase, pagoBase, null as unknown as undefined);
    expect(r).toEqual(bloqueo);
  });
});

describe("evaluar", () => {
  it.each(casos)("$nombre", ({ estado, pago, excepcion, esperado }) => {
    const r = evaluar(
      reglas,
      { ...estadoBase, ...estado },
      { ...pagoBase, ...pago },
      excepcion === undefined ? undefined : { excepcionAprobada: excepcion },
    );
    expect(r).toEqual(esperado);
  });
});
