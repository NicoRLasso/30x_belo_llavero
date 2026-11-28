/**
 * ¿Esta llave ya pagó un QR dinámico? (S-132). Solo sirve para AVISAR al leer
 * el QR: el control real contra el doble pago es la función de pago atómica
 * (`QR_YA_PAGADO`). Cliente admin; el error de base no lleva datos.
 */
import 'server-only';
import type { ClienteAdmin } from './admin';

export class ErrorPagosQr extends Error {
  readonly codigo: string;

  constructor(codigo: string) {
    super('No se pudo consultar si el QR ya se pagó.');
    this.name = 'ErrorPagosQr';
    this.codigo = codigo;
  }
}

export async function qrYaPagado(
  db: Pick<ClienteAdmin, 'from'>,
  llaveId: string,
  trxid: string,
): Promise<boolean> {
  const { data, error } = await db
    .from('belo_pagos')
    .select('id')
    .eq('llave_id', llaveId)
    .eq('qr_trxid', trxid)
    .limit(1);
  if (error) throw new ErrorPagosQr(error.code ?? 'sin código');
  return (data ?? []).length > 0;
}
