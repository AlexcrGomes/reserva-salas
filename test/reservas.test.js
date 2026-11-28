// Testes das regras de reserva. Cada teste cita o critério de aceite (CA) da SPEC que ele prova.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarReserva, cancelarReserva } from '../src/reservas.js';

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

// ---------- SPEC-002: cancelar reserva ----------
// Cenário base: agora = 08h de 01/12/2026; reserva 1 do lab-1 das 14h às 16h, da prof.ana.
const reservaBase = () => criarReserva([], pedido(), AGORA).reserva;

test('SPEC-002: reserva nasce com status "ativa"', () => {
  assert.equal(reservaBase().status, 'ativa');
});

test('CA-1: prof.ana cancela a própria reserva e recebe 200 com status "cancelada"', () => {
  // Dado: reserva 1 ativa
  const existentes = [reservaBase()];
  // Quando
  const r = cancelarReserva(existentes, 1, 'prof.ana', AGORA);
  // Então
  assert.equal(r.status, 200);
  assert.equal(r.reserva.id, 1);
  assert.equal(r.reserva.status, 'cancelada');
  // A função é pura: o array de entrada não é alterado
  assert.equal(existentes[0].status, 'ativa');
});

test('CA-2: reserva cancelada não conta como conflito; reserva ativa continua contando', () => {
  // Dado: reserva 1 cancelada
  const cancelada = cancelarReserva([reservaBase()], 1, 'prof.ana', AGORA).reserva;
  // Quando: prof.bruno pede o lab-1 das 14h às 16h
  const nova = criarReserva([cancelada], pedido({ responsavel: 'prof.bruno' }), AGORA);
  // Então
  assert.equal(nova.status, 201);
  // E: com a nova ativa, outra pessoa pede 15h às 17h
  const sobreposta = criarReserva(
    [cancelada, nova.reserva],
    pedido({ inicio: '2026-12-01T15:00:00-03:00', fim: '2026-12-01T17:00:00-03:00', responsavel: 'prof.carla' }),
    AGORA,
  );
  assert.equal(sobreposta.status, 409);
});

test('CA-4: outro professor recebe 403 e a reserva continua ativa; coordenação cancela (200)', () => {
  const existentes = [reservaBase()];
  const negado = cancelarReserva(existentes, 1, 'prof.bruno', AGORA);
  assert.equal(negado.status, 403);
  assert.ok(negado.erro);
  assert.equal(negado.reserva, undefined);
  assert.equal(existentes[0].status, 'ativa');
  // Espaços nas pontas são ignorados; maiúsculas contam
  assert.equal(cancelarReserva(existentes, 1, '  prof.ana  ', AGORA).status, 200);
  assert.equal(cancelarReserva(existentes, 1, 'Prof.Ana', AGORA).status, 403);
  // Coordenação cancela qualquer reserva (valor fixo, sem acento, case-sensitive)
  assert.equal(cancelarReserva(existentes, 1, 'coordenacao', AGORA).status, 200);
  assert.equal(cancelarReserva(existentes, 1, ' coordenacao ', AGORA).status, 200);
  assert.equal(cancelarReserva(existentes, 1, 'Coordenacao', AGORA).status, 403);
  assert.equal(cancelarReserva(existentes, 1, 'coordenação', AGORA).status, 403);
});

test('CA-5: id inexistente ou que não é número devolve 404', () => {
  const existentes = [reservaBase()];
  for (const id of ['99', 99, 'abc', '1abc', '0', '-1', '', undefined]) {
    const r = cancelarReserva(existentes, id, 'prof.ana', AGORA);
    assert.equal(r.status, 404, `id ${String(id)}`);
    assert.ok(r.erro);
  }
});

test('CA-6: solicitante vazio, só com espaços, ausente ou que não é texto devolve 400', () => {
  const existentes = [reservaBase()];
  for (const s of ['', '   ', undefined, null, 42, {}]) {
    const r = cancelarReserva(existentes, 1, s, AGORA);
    assert.equal(r.status, 400, `solicitante ${JSON.stringify(s)}`);
    assert.match(r.erro, /solicitante/);
  }
});

test('CA-7: cancelar de novo devolve 409 "Reserva já cancelada"', () => {
  const cancelada = cancelarReserva([reservaBase()], 1, 'prof.ana', AGORA).reserva;
  const r = cancelarReserva([cancelada], 1, 'prof.ana', AGORA);
  assert.equal(r.status, 409);
  assert.equal(r.erro, 'Reserva já cancelada');
});

test('CA-3: reserva que já começou devolve 409 "Reserva já iniciada"; 13h59 ainda cancela', () => {
  const existentes = [reservaBase()];
  const as14h = new Date('2026-12-01T14:00:00-03:00');
  const dono = cancelarReserva(existentes, 1, 'prof.ana', as14h);
  assert.equal(dono.status, 409);
  assert.equal(dono.erro, 'Reserva já iniciada');
  // Borda: um minuto antes ainda é aceito
  assert.equal(cancelarReserva(existentes, 1, 'prof.ana', new Date('2026-12-01T13:59:00-03:00')).status, 200);
  // Vale também para a coordenação
  assert.equal(cancelarReserva(existentes, 1, 'coordenacao', as14h).status, 409);
  // E para reserva que já terminou
  const terminada = cancelarReserva(existentes, 1, 'prof.ana', new Date('2026-12-01T17:00:00-03:00'));
  assert.equal(terminada.status, 409);
  assert.equal(terminada.erro, 'Reserva já iniciada');
});

test('SPEC-002: ordem dos erros 400 > 404 > 403 > 409 cancelada > 409 iniciada', () => {
  const as15h = new Date('2026-12-01T15:00:00-03:00');
  const ativa = reservaBase();
  const cancelada = { ...ativa, status: 'cancelada' };
  // 400 vence 404
  assert.equal(cancelarReserva([ativa], 99, '', AGORA).status, 400);
  // 404 vence 403
  assert.equal(cancelarReserva([ativa], 99, 'prof.bruno', AGORA).status, 404);
  // 403 vence 409 (cancelada e iniciada)
  assert.equal(cancelarReserva([cancelada], 1, 'prof.bruno', as15h).status, 403);
  // 409 "já cancelada" vence 409 "já iniciada"
  assert.equal(cancelarReserva([cancelada], 1, 'prof.ana', as15h).erro, 'Reserva já cancelada');
});
