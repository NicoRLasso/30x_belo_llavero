/**
 * S-168: formato SOLO DE PRESENTACION del comercio y la ciudad que vienen del QR (suelen llegar todo en
 * mayusculas). Nunca cambia el dato del comercio que se guarda ni lo que dice el bot. Si el texto ya trae
 * minusculas se respeta tal cual. No inventa tildes: solo mueve mayusculas y minusculas. Funcion pura.
 * La usan el panel (S-168) y el texto que se le pasa a la redaccion de la solicitud de excepcion.
 */
const CONECTORES = new Set(["de", "del", "la", "las", "el", "los", "y", "e", "en", "a", "o", "u"]);

export function nombreParaMostrar(texto: string): string {
  const hayLetras = /\p{L}/u.test(texto);
  const hayMinusculas = /\p{Ll}/u.test(texto);
  if (!hayLetras || hayMinusculas) return texto;
  return texto
    .split(/(\s+)/)
    .map((trozo, i) => {
      const bajo = trozo.toLocaleLowerCase("es");
      if (i > 0 && CONECTORES.has(bajo)) return bajo;
      // Mayuscula inicial al empezar la palabra y despues de guion, barra, punto o parentesis.
      return bajo.replace(/(^|[-/.(])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toLocaleUpperCase("es"));
    })
    .join("");
}
