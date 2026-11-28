import type { Metadata } from 'next';
import Image from 'next/image';
import { CopiarCodigo } from '@/componentes/entrada/CopiarCodigo';
import { DEMUESTRA_QR, TEXTOS } from '@/entrada/textos';
import { cadenaMuestra, MUESTRAS } from '@/qr/muestras';

export const metadata: Metadata = {
  title: 'QR de muestra · Belo Llavero',
  robots: { index: false, follow: false },
};

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

export default function QrDemoPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 p-6 print:p-0">
      <h1 className="text-2xl font-semibold">{TEXTOS.qrTitulo}</h1>
      <p className="max-w-2xl text-stone-700 print:hidden">{TEXTOS.qrIntro}</p>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {MUESTRAS.map((m) => (
          <li
            key={m.id}
            className="flex flex-col items-center gap-2 rounded-lg border border-neutral-300 p-4 break-inside-avoid"
          >
            <Image
              src={`/qr-demo/${m.id}.png`}
              alt={`QR de muestra de ${m.campos.nombreComercio}`}
              width={800}
              height={800}
              unoptimized
              className="h-auto w-full max-w-80"
            />
            <p id={`qr-${m.id}`} className="text-lg font-semibold">
              {m.campos.nombreComercio}
            </p>
            <p className="text-sm">
              {m.tipo} · {m.campos.montoCop === null ? 'sin monto' : pesos.format(m.campos.montoCop)}
            </p>
            <p className="text-center text-sm text-stone-700">{DEMUESTRA_QR[m.id]}</p>
            <p className="text-xs text-neutral-600">Paso {m.paso}</p>
            <CopiarCodigo codigo={cadenaMuestra(m)} comercio={m.campos.nombreComercio} idDescripcion={`qr-${m.id}`} />
            <a
              href={`/qr-demo/${m.id}.png`}
              download={`qr-${m.id}.png`}
              aria-label={`Descargar imagen del QR de ${m.campos.nombreComercio}`}
              className="flex min-h-11 w-full items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 print:hidden"
            >
              Descargar imagen
            </a>
          </li>
        ))}
      </ul>
      <footer className="text-center text-sm text-neutral-600">
        QR de muestra con formato EMVCo según la especificación pública de ACH Colombia/EASPBV para Bre-B. No son de comercios reales.
      </footer>
    </main>
  );
}
