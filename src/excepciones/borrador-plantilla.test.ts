import { describe, expect, it } from 'vitest';
import { armarBorradorPlantilla, calcularExceso, type ContextoSolicitud } from './borrador-plantilla';

const BASE: ContextoSolicitud = {
  nombrePersona: 'Gloria',
  nombreDueno: 'Camilo',
  comercio: 'DROGUERIA SAN RAFAEL',
  ciudad: 'Pereira',
  categoria: 'salud',
  montoCop: 186_000,
  motivos: ['supera_tope'],
  gastadoPeriodoCop: 407_000,
  cupoCop: 800_000,
  topePagoCop: 150_000,
  periodo: 'mensual',
  comercioNuevo: true,
  motivoPersona: 'es la medicina de la presión de todo el mes',
  excesoCop: 36_000,
};

describe('armarBorradorPlantilla', () => {
  it('reproduce el ejemplo de la spec', () => {
    expect(armarBorradorPlantilla(BASE).resumen).toBe(
      'Gloria quiere pagar $186.000 en DROGUERIA SAN RAFAEL (Pereira, Salud). Supera su tope por pago de $150.000 en $36.000. ' +
        'Lleva $407.000 de $800.000 este mes. Es un comercio nuevo. Dice: «es la medicina de la presión de todo el mes».',
    );
  });

  it('cada cifra sale del contexto: cambiar un campo cambia el resumen', () => {
    const r = armarBorradorPlantilla({
      ...BASE,
      montoCop: 250_000,
      topePagoCop: 100_000,
      excesoCop: 150_000,
      gastadoPeriodoCop: 12_000,
      cupoCop: 900_000,
      nombrePersona: 'Luz',
      comercio: 'TIENDA X',
      ciudad: 'Cali',
      periodo: 'semanal',
      comercioNuevo: false,
      motivoPersona: null,
    });
    expect(r.resumen).toBe(
      'Luz quiere pagar $250.000 en TIENDA X (Cali, Salud). Supera su tope por pago de $100.000 en $150.000. Lleva $12.000 de $900.000 esta semana.',
    );
    expect(r.opciones.subirLimite).toBe('Sube el tope por pago a $250.000 o más; aplica a los próximos pagos.');
    expect(r.opciones.rechazar).toBe('No se paga; Luz recibe el aviso.');
  });

  it('sin motivo de la persona no hay "Dice:"; sin comercio nuevo no hay aviso', () => {
    const r = armarBorradorPlantilla({ ...BASE, motivoPersona: null, comercioNuevo: false });
    expect(r.resumen).not.toContain('Dice:');
    expect(r.resumen).not.toContain('comercio nuevo');
  });

  it('subirLimite solo con supera_tope o supera_cupo', () => {
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['categoria_no_permitida'], excesoCop: 0 }).opciones.subirLimite).toBeNull();
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['sin_categoria'], excesoCop: 0 }).opciones.subirLimite).toBeNull();
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['max_pagos_dia'], excesoCop: 0 }).opciones.subirLimite).toBeNull();
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['supera_cupo'], excesoCop: 10 }).opciones.subirLimite).not.toBeNull();
  });

  it('tope y cupo a la vez: cada exceso se calcula por separado', () => {
    const c = { ...BASE, motivos: ['supera_tope', 'supera_cupo'] as ContextoSolicitud['motivos'], gastadoPeriodoCop: 700_000 };
    const r = armarBorradorPlantilla({ ...c, excesoCop: calcularExceso(c) });
    expect(r.resumen).toContain('Supera su tope por pago de $150.000 en $36.000.');
    expect(r.resumen).toContain('Supera su cupo de $800.000 en $86.000.');
  });
});

describe('opción de subir el límite (S-142)', () => {
  it('tope: pide el monto del pago', () => {
    expect(armarBorradorPlantilla(BASE).opciones.subirLimite).toBe(
      'Sube el tope por pago a $186.000 o más; aplica a los próximos pagos.',
    );
  });

  it('cupo mensual y semanal: pide gastado + monto y nunca dice "tope"', () => {
    const mensual = armarBorradorPlantilla({ ...BASE, motivos: ['supera_cupo'], gastadoPeriodoCop: 780_000, montoCop: 35_000, excesoCop: 15_000 });
    expect(mensual.opciones.subirLimite).toBe('Sube el cupo mensual a $815.000 o más; aplica a lo que queda del mes.');
    const semanal = armarBorradorPlantilla({ ...BASE, motivos: ['supera_cupo'], periodo: 'semanal', gastadoPeriodoCop: 100_000, montoCop: 50_000, excesoCop: 1 });
    expect(semanal.opciones.subirLimite).toBe('Sube el cupo semanal a $150.000 o más; aplica a lo que queda de la semana.');
    expect(mensual.opciones.subirLimite?.toLowerCase()).not.toContain('tope');
    expect(semanal.opciones.subirLimite?.toLowerCase()).not.toContain('tope');
  });

  it('tope y cupo a la vez: sin opción', () => {
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['supera_tope', 'supera_cupo'] }).opciones.subirLimite).toBeNull();
  });

  it('otros motivos: sin opción', () => {
    expect(armarBorradorPlantilla({ ...BASE, motivos: ['max_pagos_dia'], excesoCop: 0 }).opciones.subirLimite).toBeNull();
  });
});

describe('calcularExceso', () => {
  it('tope, cupo o cero', () => {
    expect(calcularExceso(BASE)).toBe(36_000);
    expect(calcularExceso({ ...BASE, motivos: ['supera_cupo'], gastadoPeriodoCop: 700_000 })).toBe(86_000);
    expect(calcularExceso({ ...BASE, motivos: ['categoria_no_permitida'] })).toBe(0);
  });
});
