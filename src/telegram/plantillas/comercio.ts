/**
 * Nombre del comercio del QR, legible para la persona (S-131). Función pura.
 *
 * Quita caracteres de control y de formato (incluidas las marcas bidi) y las
 * comillas dobles, colapsa espacios y pasa cada palabra a tipo título (sin
 * excepciones, para que coincida con el guion). Conserva los números y recorta
 * a 40 caracteres con "…". No añade tildes: el QR no las trae.
 */

const LONGITUD_MAXIMA = 40;

export function nombreComercioVisible(nombre: string): string {
  const limpio = nombre
    .replace(/[\p{Cc}\p{Cf}"]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

  const titulo = limpio
    .split(" ")
    .map((palabra) => {
      const [primera = "", ...resto] = Array.from(palabra);
      return primera.toUpperCase() + resto.join("").toLowerCase();
    })
    .join(" ");

  const caracteres = Array.from(titulo);
  if (caracteres.length <= LONGITUD_MAXIMA) return titulo;
  return `${caracteres.slice(0, LONGITUD_MAXIMA - 1).join("").trimEnd()}…`;
}
