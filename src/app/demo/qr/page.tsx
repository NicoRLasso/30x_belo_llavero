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
    <div className="flex-1 bg-noche font-marca text-texto print:bg-white print:text-black">
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 p-6 print:p-0">
      <h1 className="text-2xl font-semibold text-titular print:text-black">{TEXTOS.qrTitulo}</h1>
      <p className="max-w-2xl text-texto print:hidden">{TEXTOS.qrIntro}</p>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {MUESTRAS.map((m) => (
          <li
            key={m.id}
            className="flex flex-col items-center gap-2 rounded-tarjeta bg-carbon p-4 break-inside-avoid print:border print:border-neutral-300 print:bg-white"
          >
            <Image
              src={`/qr-demo/${m.id}.png`}
              alt={`QR de muestra de ${m.campos.nombreComercio}`}
              width={800}
              height={800}
              unoptimized
              className="h-auto w-full max-w-80 rounded-xl bg-white p-3"
            />
            <p id={`qr-${m.id}`} className="text-lg font-semibold text-titular print:text-black">
              {m.campos.nombreComercio}
            </p>
            <p className="text-sm text-texto print:text-black">
              {m.tipo} · {m.campos.montoCop === null ? 'sin monto' : pesos.format(m.campos.montoCop)}
            </p>
            <p className="text-center text-sm text-texto print:text-black">{DEMUESTRA_QR[m.id]}</p>
            <p className="text-xs text-texto-suave print:text-black">Paso {m.paso}</p>
            <CopiarCodigo codigo={cadenaMuestra(m)} comercio={m.campos.nombreComercio} idDescripcion={`qr-${m.id}`} />
            <a
              href={`/qr-demo/${m.id}.png`}
              download={`qr-${m.id}.png`}
              aria-label={`Descargar imagen del QR de ${m.campos.nombreComercio}`}
              className="flex min-h-11 w-full items-center justify-center rounded-full border border-white/60 px-4 py-2 text-sm font-semibold text-titular hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-menta print:hidden"
            >
              Descargar imagen
            </a>
          </li>
        ))}
      </ul>
      <footer className="text-center text-sm text-texto-suave print:text-black">
        QR de muestra con formato EMVCo según la especificación pública de ACH Colombia/EASPBV para Bre-B. No son de comercios reales.
      </footer>
    </main>
    </div>
  );
}
