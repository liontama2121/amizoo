import test from 'node:test';
import assert from 'node:assert/strict';
import { envConLimite } from '../functions/_lib/util.js';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequest as api } from '../functions/api/[[ruta]].js';

const nunca = () => new Promise(() => {});
const dbFalsa = (responder) => {
  const st = { bind: () => st, first: responder, all: responder, run: responder };
  return { prepare: () => st, batch: responder };
};
const cookie = { cookie: 'amizoo_s=' + 'a'.repeat(43) };
const SESSION_SECRET = 'x'.repeat(40);

test('una consulta colgada termina con 503 y la siguiente petición funciona', async () => {
  const colgado = envConLimite({ DB: dbFalsa(nunca) }, 20);
  await assert.rejects(colgado.DB.prepare('SELECT 1').bind(1).first(), { status: 503 });
  await assert.rejects(colgado.DB.prepare('SELECT 1').all(), { status: 503 });
  await assert.rejects(colgado.DB.prepare('UPDATE x').run(), { status: 503 });
  await assert.rejects(colgado.DB.batch([colgado.DB.prepare('UPDATE x').bind(1)]), { status: 503 });
  const sano = envConLimite({ DB: dbFalsa(async () => 'ok'), OTRA: 1 }, 20);
  assert.equal(await sano.DB.prepare('SELECT 1').first(), 'ok');
  assert.equal(sano.OTRA, 1);
});

test('batch entrega a D1 las sentencias originales', async () => {
  const original = { bind: () => original };
  let recibidas;
  const env = envConLimite({ DB: { prepare: () => original, batch: async (l) => { recibidas = l; } } });
  await env.DB.batch([env.DB.prepare('UPDATE x').bind(1)]);
  assert.equal(recibidas[0], original);
});

test('con D1 colgada, /panel y la API responden 503', async () => {
  const env = { DB: dbFalsa(nunca), SESSION_SECRET };
  const [pagina, servicios] = await Promise.all([
    middleware({ request: new Request('https://x.co/panel', { headers: cookie }), env, next: () => assert.fail('no debe seguir') }),
    api({ request: new Request('https://x.co/api/servicios'), env }),
  ]);
  assert.equal(pagina.status, 503);
  assert.equal(servicios.status, 503);
});
