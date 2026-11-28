import type { Metadata } from 'next';
import Image from 'next/image';
import { MUESTRAS } from '@/qr/muestras';

export const metadata: Metadata = {
  title: 'QR de muestra · Belo Llavero',
};

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });

export default function QrDemoPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 p-6 print:p-0">
      <h1 className="text-2xl font-semibold">QR de muestra para la demo</h1>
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
            <p className="text-lg font-semibold">{m.campos.nombreComercio}</p>
            <p className="text-sm">
              {m.tipo} · {m.campos.montoCop === null ? 'sin monto' : pesos.format(m.campos.montoCop)}
            </p>
            <p className="text-xs text-neutral-500">Paso {m.paso}</p>
          </li>
        ))}
      </ul>
      <footer className="text-center text-sm text-neutral-500">
        QR de muestra con formato EMVCo según la especificación pública de ACH Colombia/EASPBV para Bre-B. No son de comercios reales.
      </footer>
    </main>
  );
}
