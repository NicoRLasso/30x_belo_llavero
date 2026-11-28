import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { updateSchema } from './tipos';

function crudo(nombre: string): unknown {
  return JSON.parse(readFileSync(join(__dirname, 'fixtures', `${nombre}.json`), 'utf8'));
}

describe('updateSchema, tipos de mensaje que el bot no lee (S-135)', () => {
  it.each(['voice', 'audio', 'video_note', 'sticker', 'animation'])('un update con %s pasa el esquema y conserva el campo', (campo) => {
    const message = { message_id: 7, chat: { id: 990000001 }, [campo]: { file_id: 'x', file_unique_id: 'y' } };
    const parseado = updateSchema.parse({ update_id: 900000200, message });
    expect(parseado.message?.[campo as 'voice']).toEqual({ file_id: 'x', file_unique_id: 'y' });
  });

  it('el contenido de voz no se valida: cualquier forma pasa', () => {
    expect(() => updateSchema.parse({ update_id: 1, message: { message_id: 1, chat: { id: 1 }, voice: 'lo que sea' } })).not.toThrow();
  });

  it('un update con voz del fixture pasa el esquema', () => {
    expect(() => updateSchema.parse(crudo('voz'))).not.toThrow();
  });

  it('un update sin tipos nuevos sigue pasando igual', () => {
    expect(updateSchema.parse(crudo('texto')).message?.text).toBeDefined();
  });
});
