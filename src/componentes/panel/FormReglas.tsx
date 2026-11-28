"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import type { Periodo, Reglas } from "@/dominio/tipos";
import {
  CATEGORIAS_EDITABLES,
  CUPO_MAX_COP,
  CUPO_MIN_COP,
  ETIQUETAS_CATEGORIA,
  PAGOS_DIA_MAX,
  PAGOS_DIA_MIN,
  TOPE_MIN_COP,
  validarReglas,
  type CampoReglas,
  type CategoriaEditable,
  type ErroresReglas,
} from "@/panel/esquema-reglas";

/** 800000 -> "800.000" (formato colombiano, sin símbolo). */
function conMiles(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Deja solo dígitos y los muestra con puntos de miles. */
function formatearEscrito(texto: string): string {
  const digitos = texto.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);
  return digitos === "" ? "" : conMiles(Number(digitos));
}

function aNumero(texto: string): number | undefined {
  const digitos = texto.replace(/\D/g, "");
  return digitos === "" ? undefined : Number(digitos);
}

type Estado = { fase: "reposo" } | { fase: "guardando" } | { fase: "guardado" } | { fase: "error"; mensaje: string };

interface Props {
  llaveId: string;
  nombre: string;
  inicial: Reglas;
}

export function FormReglas({ llaveId, nombre, inicial }: Props) {
  const router = useRouter();
  const id = useId();
  const [base, setBase] = useState<Reglas>(inicial);
  const [periodo, setPeriodo] = useState<Periodo>(inicial.periodo);
  const [cupo, setCupo] = useState(conMiles(inicial.cupoCop));
  const [tope, setTope] = useState(conMiles(inicial.topePagoCop));
  const [maxPagos, setMaxPagos] = useState(String(inicial.maxPagosDia));
  const [categorias, setCategorias] = useState<ReadonlySet<CategoriaEditable>>(
    new Set(CATEGORIAS_EDITABLES.filter((c) => inicial.categorias.includes(c))),
  );
  const [errores, setErrores] = useState<ErroresReglas>({});
  const [estado, setEstado] = useState<Estado>({ fase: "reposo" });

  function borrador(): Record<string, unknown> {
    return {
      periodo,
      cupoCop: aNumero(cupo),
      topePagoCop: aNumero(tope),
      categorias: CATEGORIAS_EDITABLES.filter((c) => categorias.has(c)),
      maxPagosDia: aNumero(maxPagos),
    };
  }

  const v = validarReglas(borrador());
  const sinCambios =
    v.ok &&
    v.reglas.periodo === base.periodo &&
    v.reglas.cupoCop === base.cupoCop &&
    v.reglas.topePagoCop === base.topePagoCop &&
    v.reglas.maxPagosDia === base.maxPagosDia &&
    v.reglas.categorias.length === base.categorias.length &&
    v.reglas.categorias.every((c) => base.categorias.includes(c));

  function tocar() {
    setEstado((e) => (e.fase === "guardando" ? e : { fase: "reposo" }));
  }

  function alternar(c: CategoriaEditable) {
    tocar();
    setErrores((e) => ({ ...e, categorias: undefined }));
    setCategorias((previas) => {
      const nuevas = new Set(previas);
      if (nuevas.has(c)) nuevas.delete(c);
      else nuevas.add(c);
      return nuevas;
    });
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (estado.fase === "guardando") return;
    // Comodidad: el servidor vuelve a validar todo.
    if (!v.ok) {
      setErrores(v.errores);
      setEstado({ fase: "error", mensaje: "Revisa los campos marcados." });
      return;
    }
    setErrores({});
    setEstado({ fase: "guardando" });
    try {
      const r = await fetch(`/api/panel/llaves/${encodeURIComponent(llaveId)}/reglas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v.reglas),
      });
      if (r.status === 401) {
        router.push("/");
        return;
      }
      if (r.status === 400) {
        const cuerpo = (await r.json().catch(() => null)) as { errores?: ErroresReglas } | null;
        setErrores(cuerpo?.errores ?? {});
        setEstado({ fase: "error", mensaje: "El servidor no aceptó algunos valores. Revisa los campos marcados." });
        return;
      }
      if (!r.ok) {
        setEstado({
          fase: "error",
          mensaje: r.status === 404 ? "Esta llave ya no existe en tu espacio." : "No se pudo guardar. Intenta de nuevo.",
        });
        return;
      }
      setBase(v.reglas);
      setEstado({ fase: "guardado" });
      router.refresh();
    } catch {
      setEstado({ fase: "error", mensaje: "No se pudo guardar. Revisa tu conexión e intenta de nuevo." });
    }
  }

  const guardando = estado.fase === "guardando";
  const campo = (c: CampoReglas) => ({
    "aria-invalid": errores[c] ? (true as const) : undefined,
    "aria-describedby": errores[c] ? `${id}-${c}-error` : `${id}-${c}-ayuda`,
  });

  return (
    <form
      onSubmit={guardar}
      noValidate
      aria-labelledby={`${id}-titulo`}
      className="flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
    >
      <div>
        <h2 id={`${id}-titulo`} className="text-base font-semibold">
          Reglas de la llave
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          {"Lo que "}
          <bdi>{nombre}</bdi>
          {" puede pagar sin pedirte permiso. Fuera de estas reglas, te pregunta."}
        </p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-stone-800">El cupo se renueva</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["mensual", "semanal"] as const).map((p) => (
            <label
              key={p}
              className={`flex cursor-pointer items-center justify-center rounded-xl border px-3 py-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal-700 ${
                periodo === p ? "border-teal-800 bg-teal-50 text-teal-950" : "border-stone-300 text-stone-800 hover:bg-stone-50"
              }`}
            >
              <input
                type="radio"
                name={`${id}-periodo`}
                value={p}
                checked={periodo === p}
                onChange={() => {
                  tocar();
                  setPeriodo(p);
                }}
                className="sr-only"
              />
              {p === "mensual" ? "Cada mes" : "Cada semana"}
            </label>
          ))}
        </div>
        {errores.periodo ? <MensajeCampo id={`${id}-periodo-error`} texto={errores.periodo} /> : null}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-cupo`} className="text-sm font-medium text-stone-800">
          {`Cupo ${periodo === "semanal" ? "semanal" : "mensual"}`}
        </label>
        <CampoPesos
          id={`${id}-cupo`}
          valor={cupo}
          onCambio={(t) => {
            tocar();
            setErrores((e) => ({ ...e, cupoCop: undefined }));
            setCupo(formatearEscrito(t));
          }}
          propsAria={campo("cupoCop")}
        />
        {errores.cupoCop ? (
          <MensajeCampo id={`${id}-cupoCop-error`} texto={errores.cupoCop} />
        ) : (
          <Ayuda id={`${id}-cupoCop-ayuda`} texto={`Entre $${conMiles(CUPO_MIN_COP)} y $${conMiles(CUPO_MAX_COP)}.`} />
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-tope`} className="text-sm font-medium text-stone-800">
          Tope por pago
        </label>
        <CampoPesos
          id={`${id}-tope`}
          valor={tope}
          onCambio={(t) => {
            tocar();
            setErrores((e) => ({ ...e, topePagoCop: undefined }));
            setTope(formatearEscrito(t));
          }}
          propsAria={campo("topePagoCop")}
        />
        {errores.topePagoCop ? (
          <MensajeCampo id={`${id}-topePagoCop-error`} texto={errores.topePagoCop} />
        ) : (
          <Ayuda id={`${id}-topePagoCop-ayuda`} texto={`Desde $${conMiles(TOPE_MIN_COP)}, sin pasar del cupo.`} />
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-pagos`} className="text-sm font-medium text-stone-800">
          Máximo de pagos por día
        </label>
        <input
          id={`${id}-pagos`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={maxPagos}
          onChange={(e) => {
            tocar();
            setErrores((x) => ({ ...x, maxPagosDia: undefined }));
            setMaxPagos(e.target.value.replace(/\D/g, "").slice(0, 2));
          }}
          {...campo("maxPagosDia")}
          className="w-28 rounded-xl border border-stone-300 px-3 py-2.5 text-base tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 aria-[invalid=true]:border-red-600"
        />
        {errores.maxPagosDia ? (
          <MensajeCampo id={`${id}-maxPagosDia-error`} texto={errores.maxPagosDia} />
        ) : (
          <Ayuda id={`${id}-maxPagosDia-ayuda`} texto={`De ${PAGOS_DIA_MIN} a ${PAGOS_DIA_MAX}.`} />
        )}
      </div>

      <fieldset className="flex flex-col gap-2" aria-describedby={errores.categorias ? `${id}-categorias-error` : undefined}>
        <legend className="text-sm font-medium text-stone-800">Categorías permitidas</legend>
        <div className="grid grid-cols-2 gap-2">
          {CATEGORIAS_EDITABLES.map((c) => (
            <label
              key={c}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 hover:bg-stone-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal-700"
            >
              <input
                type="checkbox"
                checked={categorias.has(c)}
                onChange={() => alternar(c)}
                className="size-4 accent-teal-800"
              />
              {ETIQUETAS_CATEGORIA[c]}
            </label>
          ))}
        </div>
        {errores.categorias ? <MensajeCampo id={`${id}-categorias-error`} texto={errores.categorias} /> : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <button
          type="submit"
          disabled={guardando || sinCambios}
          className="w-full rounded-xl bg-teal-900 px-4 py-3 text-base font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar reglas"}
        </button>
        {estado.fase === "guardado" ? (
          <p role="status" className="text-sm font-medium text-emerald-800">
            Reglas guardadas. Ya valen para el próximo pago.
          </p>
        ) : null}
        {estado.fase === "error" ? (
          <p role="alert" className="text-sm text-red-700">
            {estado.mensaje}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function CampoPesos({
  id,
  valor,
  onCambio,
  propsAria,
}: {
  id: string;
  valor: string;
  onCambio: (texto: string) => void;
  propsAria: { "aria-invalid": true | undefined; "aria-describedby": string };
}) {
  return (
    <div className="flex items-center rounded-xl border border-stone-300 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-700 has-[[aria-invalid=true]]:border-red-600">
      <span aria-hidden="true" className="pl-3 text-base text-stone-500">
        $
      </span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        {...propsAria}
        className="min-w-0 flex-1 rounded-xl bg-transparent px-2 py-2.5 text-base tabular-nums outline-none"
      />
      <span aria-hidden="true" className="pr-3 text-sm text-stone-500">
        COP
      </span>
    </div>
  );
}

function Ayuda({ id, texto }: { id: string; texto: string }) {
  return (
    <p id={id} className="text-xs text-stone-500">
      {texto}
    </p>
  );
}

function MensajeCampo({ id, texto }: { id: string; texto: string }) {
  return (
    <p id={id} role="alert" className="text-sm text-red-700">
      {texto}
    </p>
  );
}
