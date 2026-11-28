# Belo Llavero

Prototipo del hackathon 30X (sponsor Belo): un bot de Telegram y un panel para organizar pagos con llaves Bre-B.

## Correr y desplegar

```bash
pnpm install
pnpm dev        # servidor local en http://localhost:3000
pnpm check      # typecheck + lint + tests
```

- Variables: copia los nombres de `.env.example` a `.env.local` (ignorado por git). Nunca se suben valores.
- Producción: https://30x-belo-llavero.vercel.app. Cada push a `main` despliega solo en Vercel.
- `GET /api/salud/version` devuelve `{ "commit": "<sha>" }` del despliegue activo; sirve para saber si ya tiene el último commit.
- Cambiar una variable en Vercel solo aplica a despliegues nuevos: hay que redesplegar.
- Registrar el webhook de Telegram (lo corre quien orquesta, con `.env.local`): `pnpm telegram:webhook`.
