/**
 * Proxy de Next 16 (S-110a): refresca la sesión anónima de Supabase en cada
 * petición y corta lo protegido sin sesión. Es una primera barrera, no la
 * única: cada Route Handler y Server Action del panel llama a `exigirDueno()`.
 *
 * - `/panel/**` sin sesión → redirige a `/`.
 * - `/api/panel/**` y `/api/demo/**` sin sesión → 401.
 * - `/verificar` y `/api/verificacion/**` (S-168): ni se toca la sesion ni se pone ninguna cookie; el token
 *   del enlace es la unica autorizacion y esas rutas no usan la sesion del panel.
 * - El resto (`/`, `/demo/qr`, `/api/espacios`, `/api/telegram/**`,
 *   `/api/salud/**`, ...) pasa.
 *
 * Autocontenido a propósito: no importa módulos `server-only`.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type Proteccion = "pagina" | "api" | "libre";

function proteccionDe(ruta: string): Proteccion {
  if (ruta === "/panel" || ruta.startsWith("/panel/")) return "pagina";
  for (const prefijo of ["/api/panel", "/api/demo"]) {
    if (ruta === prefijo || ruta.startsWith(`${prefijo}/`)) return "api";
  }
  return "libre";
}

/** Copia las cookies y las cabeceras de caché de la sesión a otra respuesta. */
function conSesion(destino: NextResponse, origen: NextResponse): NextResponse {
  for (const cookie of origen.cookies.getAll()) destino.cookies.set(cookie);
  for (const cabecera of ["cache-control", "expires", "pragma"]) {
    const valor = origen.headers.get(cabecera);
    if (valor !== null) destino.headers.set(cabecera, valor);
  }
  return destino;
}

/** Rutas de la verificacion simulada: sin cliente de Supabase, asi nunca devuelven `Set-Cookie`. */
function sinSesion(ruta: string): boolean {
  return ["/verificar", "/api/verificacion"].some((prefijo) => ruta === prefijo || ruta.startsWith(`${prefijo}/`));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (sinSesion(request.nextUrl.pathname)) return NextResponse.next({ request });
  const proteccion = proteccionDe(request.nextUrl.pathname);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !llave) {
    // Sin configuración no hay sesión posible: lo protegido queda cerrado.
    if (proteccion === "pagina") return NextResponse.redirect(new URL("/", request.url));
    if (proteccion === "api") return NextResponse.json({ ok: false, motivo: "NO_AUTORIZADO" }, { status: 401 });
    return NextResponse.next({ request });
  }

  let respuesta = NextResponse.next({ request });
  const supabase = createServerClient(url, llave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(aEscribir, cabeceras) {
        for (const { name, value } of aEscribir) request.cookies.set(name, value);
        respuesta = NextResponse.next({ request });
        for (const { name, value, options } of aEscribir) respuesta.cookies.set(name, value, options);
        for (const [clave, valor] of Object.entries(cabeceras)) respuesta.headers.set(clave, valor);
      },
    },
  });

  // Verifica el JWT y lo refresca si está por vencer. Nada entre crear el
  // cliente y esta llamada.
  const { data } = await supabase.auth.getClaims();
  const conSesionValida = typeof data?.claims.sub === "string" && data.claims.sub.length > 0;

  if (!conSesionValida) {
    if (proteccion === "pagina") return conSesion(NextResponse.redirect(new URL("/", request.url)), respuesta);
    if (proteccion === "api") {
      return conSesion(NextResponse.json({ ok: false, motivo: "NO_AUTORIZADO" }, { status: 401 }), respuesta);
    }
  }
  return respuesta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
