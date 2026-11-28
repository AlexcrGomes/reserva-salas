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
