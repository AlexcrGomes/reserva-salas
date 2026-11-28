// Teste de ponta a ponta da API: sobe o servidor numa porta livre e faz requisições de verdade.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../src/app.js';

let servidor;
let base;

before(async () => {
  servidor = createServer(criarApp({ agora: () => new Date('2026-12-01T08:00:00-03:00') }));
  await new Promise((ok) => servidor.listen(0, ok));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

test('GET /salas lista as salas', async () => {
  const resp = await fetch(`${base}/salas`);
  assert.equal(resp.status, 200);
  const salas = await resp.json();
  assert.ok(salas.length >= 1);
});

test('POST /reservas cria e GET /reservas mostra a reserva', async () => {
  const criar = await fetch(`${base}/reservas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sala: 'auditorio', inicio: '2026-12-02T09:00:00-03:00', fim: '2026-12-02T11:00:00-03:00', responsavel: 'prof.bruno' }),
  });
  assert.equal(criar.status, 201);
  const lista = await (await fetch(`${base}/reservas`)).json();
  assert.ok(lista.some((r) => r.responsavel === 'prof.bruno'));
});

test('CA-3: POST /reservas no passado devolve 400 com a mensagem', async () => {
  // Dado: o servidor de teste está em 01/12 às 08h
  // Quando: peço uma reserva no dia anterior
  const resp = await fetch(`${base}/reservas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sala: 'lab-2', inicio: '2026-11-30T09:00:00-03:00', fim: '2026-11-30T10:00:00-03:00', responsavel: 'prof.ana' }),
  });
  // Então
  assert.equal(resp.status, 400);
  assert.match((await resp.json()).erro, /passado/);
});

test('CA-2: POST /reservas sobreposto na mesma sala devolve 409 com a mensagem', async () => {
  const reservar = (inicio, fim, responsavel) => fetch(`${base}/reservas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sala: 'lab-1', inicio, fim, responsavel }),
  });
  // Dado: lab-1 reservado em 03/12 das 14h às 16h
  const primeira = await reservar('2026-12-03T14:00:00-03:00', '2026-12-03T16:00:00-03:00', 'prof.ana');
  assert.equal(primeira.status, 201);
  // Quando: outra pessoa pede das 15h às 17h
  const segunda = await reservar('2026-12-03T15:00:00-03:00', '2026-12-03T17:00:00-03:00', 'prof.bruno');
  // Então
  assert.equal(segunda.status, 409);
  assert.match((await segunda.json()).erro, /já está reservado em 03\/12\/2026 das 14:00 às 16:00/);
});

test('JSON inválido devolve 400', async () => {
  const resp = await fetch(`${base}/reservas`, { method: 'POST', body: '{isso não é json' });
  assert.equal(resp.status, 400);
});

// ---------- SPEC-002: cancelar reserva (cada teste com servidor próprio) ----------
// Cenário base: agora = 08h de 01/12/2026; reserva 1 do lab-1 das 14h às 16h, da prof.ana.
async function comServidor(fn) {
  const srv = createServer(criarApp({ agora: () => new Date('2026-12-01T08:00:00-03:00') }));
  await new Promise((ok) => srv.listen(0, ok));
  const url = `http://localhost:${srv.address().port}`;
  const json = (caminho, metodo, corpo) => fetch(`${url}${caminho}`, {
    method: metodo,
    headers: { 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const reservar = (responsavel, inicio = '2026-12-01T14:00:00-03:00', fim = '2026-12-01T16:00:00-03:00') =>
    json('/reservas', 'POST', { sala: 'lab-1', inicio, fim, responsavel });
  try {
    await fn({ json, reservar });
  } finally {
    srv.close();
  }
}

test('CA-1: POST /reservas/:id/cancelar devolve 200 e GET /reservas mostra a reserva cancelada', async () => {
  await comServidor(async ({ json, reservar }) => {
    const criada = await (await reservar('prof.ana')).json();
    assert.equal(criada.status, 'ativa');
    const resp = await json(`/reservas/${criada.id}/cancelar`, 'POST', { solicitante: 'prof.ana' });
    assert.equal(resp.status, 200);
    assert.equal((await resp.json()).status, 'cancelada');
    const lista = await (await fetch(resp.url.replace(/\/reservas\/.*/, '/reservas'))).json();
    assert.equal(lista.find((r) => r.id === criada.id).status, 'cancelada');
  });
});

test('CA-2: depois de cancelar, outra pessoa reserva o mesmo horário (201); ativa continua conflitando (409)', async () => {
  await comServidor(async ({ json, reservar }) => {
    const { id } = await (await reservar('prof.ana')).json();
    await json(`/reservas/${id}/cancelar`, 'POST', { solicitante: 'prof.ana' });
    assert.equal((await reservar('prof.bruno')).status, 201);
    assert.equal((await reservar('prof.carla', '2026-12-01T15:00:00-03:00', '2026-12-01T17:00:00-03:00')).status, 409);
  });
});

test('CA-5: POST /reservas/99/cancelar e /reservas/abc/cancelar devolvem 404', async () => {
  await comServidor(async ({ json, reservar }) => {
    await reservar('prof.ana');
    for (const id of ['99', 'abc']) {
      const resp = await json(`/reservas/${id}/cancelar`, 'POST', { solicitante: 'prof.ana' });
      assert.equal(resp.status, 404);
      // Precisa ser o 404 da reserva, não o 404 genérico de rota inexistente
      assert.match((await resp.json()).erro, /Reserva não encontrada/);
    }
  });
});

test('CA-6: cancelar sem solicitante (corpo vazio ou campo ausente) devolve 400', async () => {
  await comServidor(async ({ json, reservar }) => {
    const { id } = await (await reservar('prof.ana')).json();
    const semCorpo = await json(`/reservas/${id}/cancelar`, 'POST');
    assert.equal(semCorpo.status, 400);
    const vazio = await json(`/reservas/${id}/cancelar`, 'POST', { solicitante: '   ' });
    assert.equal(vazio.status, 400);
    assert.ok((await vazio.json()).erro);
  });
});
