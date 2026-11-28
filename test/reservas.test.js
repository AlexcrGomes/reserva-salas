// Testes das regras de reserva. Cada teste cita o critério de aceite (CA) da SPEC que ele prova.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarReserva } from '../src/reservas.js';

const AGORA = new Date('2026-12-01T08:00:00-03:00');
const pedido = (extra = {}) => ({
  sala: 'lab-1',
  inicio: '2026-12-01T14:00:00-03:00',
  fim: '2026-12-01T16:00:00-03:00',
  responsavel: 'prof.ana',
  ...extra,
});

test('CA-1: sala livre é reservada', () => {
  const r = criarReserva([], pedido(), AGORA);
  assert.equal(r.status, 201);
  assert.equal(r.reserva.sala, 'lab-1');
  assert.equal(r.reserva.responsavel, 'prof.ana');
});

test('campo obrigatório ausente devolve 400 dizendo qual falta', () => {
  const r = criarReserva([], pedido({ responsavel: '' }), AGORA);
  assert.equal(r.status, 400);
  assert.match(r.erro, /responsavel/);
});

test('sala inexistente devolve 404', () => {
  const r = criarReserva([], pedido({ sala: 'sala-que-nao-existe' }), AGORA);
  assert.equal(r.status, 404);
});

test('fim antes do início devolve 400', () => {
  const r = criarReserva([], pedido({ fim: '2026-12-01T13:00:00-03:00' }), AGORA);
  assert.equal(r.status, 400);
});

test('CA-3: reserva que começa no passado devolve 400', () => {
  // Dado: agora são 08h
  // Quando: peço das 07h às 09h (começa no passado)
  const r = criarReserva([], pedido({ inicio: '2026-12-01T07:00:00-03:00', fim: '2026-12-01T09:00:00-03:00' }), AGORA);
  // Então
  assert.equal(r.status, 400);
  assert.match(r.erro, /passado/);

  // Borda (decidido na SPEC): começar exatamente agora não é passado
  const borda = criarReserva([], pedido({ inicio: '2026-12-01T08:00:00-03:00', fim: '2026-12-01T09:00:00-03:00' }), AGORA);
  assert.equal(borda.status, 201);
});

test('CA-3: bordas de tempo (inteira no passado, 1s antes, mesmo instante em outro fuso)', () => {
  // Dado: agora são 08h (-03:00)
  // Quando: a reserva inteira já passou (06h às 07h)
  const inteira = criarReserva([], pedido({ inicio: '2026-12-01T06:00:00-03:00', fim: '2026-12-01T07:00:00-03:00' }), AGORA);
  // Então
  assert.equal(inteira.status, 400);
  assert.match(inteira.erro, /passado/);

  // Um segundo antes de agora já é passado
  const umSegundo = criarReserva([], pedido({ inicio: '2026-12-01T07:59:59-03:00', fim: '2026-12-01T09:00:00-03:00' }), AGORA);
  assert.equal(umSegundo.status, 400);
  assert.match(umSegundo.erro, /passado/);

  // 11h Z é o mesmo instante que 08h -03:00: não é passado
  const outroFuso = criarReserva([], pedido({ inicio: '2026-12-01T11:00:00Z', fim: '2026-12-01T12:00:00Z' }), AGORA);
  assert.equal(outroFuso.status, 201);
});

test('CA-2: horário sobreposto na mesma sala devolve 409; encostado e outra sala não conflitam', () => {
  // Dado: lab-1 reservado das 14h às 16h pela prof.ana
  const existente = criarReserva([], pedido(), AGORA).reserva;
  const existentes = [existente];

  // Quando: outra pessoa pede o lab-1 das 15h às 17h
  const sobreposto = criarReserva(existentes, pedido({ inicio: '2026-12-01T15:00:00-03:00', fim: '2026-12-01T17:00:00-03:00', responsavel: 'prof.bruno' }), AGORA);
  // Então: 409 com a mensagem do conflito
  assert.equal(sobreposto.status, 409);
  assert.match(sobreposto.erro, /já está reservado em 01\/12\/2026 das 14:00 às 16:00/);
  assert.match(sobreposto.erro, /Escolha outro horário ou outra sala/);
  assert.doesNotMatch(sobreposto.erro, /prof\.ana|Z\b|T\d\d:/); // sem dado de terceiros e sem UTC

  // Também é conflito: pedido que contém a reserva (13h–17h) e pedido dentro dela (14h30–15h)
  const contem = criarReserva(existentes, pedido({ inicio: '2026-12-01T13:00:00-03:00', fim: '2026-12-01T17:00:00-03:00' }), AGORA);
  assert.equal(contem.status, 409);
  const dentro = criarReserva(existentes, pedido({ inicio: '2026-12-01T14:30:00-03:00', fim: '2026-12-01T15:00:00-03:00' }), AGORA);
  assert.equal(dentro.status, 409);

  // Borda: horário encostado (16h às 18h) não é conflito
  const encostado = criarReserva(existentes, pedido({ inicio: '2026-12-01T16:00:00-03:00', fim: '2026-12-01T18:00:00-03:00' }), AGORA);
  assert.equal(encostado.status, 201);

  // Outra sala no mesmo horário não é conflito
  const outraSala = criarReserva(existentes, pedido({ sala: 'lab-2' }), AGORA);
  assert.equal(outraSala.status, 201);
});
