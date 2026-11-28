// Regras de reserva de salas (SPEC-001).
// Funções puras: recebem os dados e devolvem um resultado { status, reserva | erro }.
// Não leem relógio nem banco por conta própria, por isso são fáceis de testar.
import { salaExiste } from './salas.js';

// Quem pode cancelar qualquer reserva (SPEC-002).
const COORDENACAO = 'coordenacao';
const CAMPOS_OBRIGATORIOS = ['sala', 'inicio', 'fim', 'responsavel'];

// Formatação para mensagens: sempre no fuso -03:00, nunca UTC.
const FUSO = 'America/Sao_Paulo';
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
const data = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: FUSO });

/**
 * Tenta criar uma reserva.
 * @param {Array} reservas  reservas que já existem
 * @param {object} pedido   { sala, inicio, fim, responsavel } com datas em ISO 8601
 * @param {Date} agora      momento atual (injetado para o teste controlar o tempo)
 */
export function criarReserva(reservas, pedido, agora = new Date()) {
  const faltando = CAMPOS_OBRIGATORIOS.filter((campo) => !pedido?.[campo]);
  if (faltando.length) return { status: 400, erro: `Campos obrigatórios: ${faltando.join(', ')}` };

  if (!salaExiste(pedido.sala)) return { status: 404, erro: `Sala não encontrada: ${pedido.sala}` };

  const inicio = new Date(pedido.inicio);
  const fim = new Date(pedido.fim);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fim.getTime())) {
    return { status: 400, erro: 'Datas inválidas: use ISO 8601, ex.: 2026-12-01T14:00:00-03:00' };
  }
  if (fim <= inicio) return { status: 400, erro: 'O fim precisa ser depois do início' };

  // CA-3 (SPEC-001): só é passado se inicio < agora; começar exatamente agora é permitido.
  if (inicio < agora) return { status: 400, erro: 'Não é possível reservar no passado. Escolha um horário a partir de agora.' };
  // CA-2 (SPEC-001): conflita se for a mesma sala e os intervalos se sobrepõem.
  // Comparação estrita: horário encostado (fim de uma = início da outra) não é conflito.
  // SPEC-002 CA-2: reserva cancelada não conta como conflito.
  const conflito = reservas.find(
    (r) => r.status !== 'cancelada' && r.sala === pedido.sala && inicio < new Date(r.fim) && fim > new Date(r.inicio),
  );
  if (conflito) {
    return {
      status: 409,
      erro: `O ${conflito.sala} já está reservado em ${data(conflito.inicio)} das ${hora(conflito.inicio)} às ${hora(conflito.fim)}. Escolha outro horário ou outra sala.`,
    };
  }

  const reserva = {
    id: reservas.length + 1,
    sala: pedido.sala,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    responsavel: pedido.responsavel,
    status: 'ativa',
  };
  return { status: 201, reserva };
}

/**
 * Cancela uma reserva (SPEC-002). Não altera o array: devolve uma cópia com status 'cancelada'.
 * @param {Array} reservas  reservas que já existem
 * @param {string} id       id vindo da URL
 * @param {string} solicitante  quem pede o cancelamento
 * @param {Date} agora      momento atual (injetado)
 */
export function cancelarReserva(reservas, id, solicitante, agora = new Date()) {
  const nome = typeof solicitante === 'string' ? solicitante.trim() : '';
  if (!nome) return { status: 400, erro: 'Informe o solicitante. Envie o campo solicitante com o seu nome no corpo do pedido.' };

  // Só ids como 1, 2, 10 são válidos; "abc", "1abc", "0" e "-1" caem em 404.
  const reserva = /^[1-9]\d*$/.test(String(id)) ? reservas.find((r) => String(r.id) === String(id)) : undefined;
  if (!reserva) return { status: 404, erro: `Reserva não encontrada: ${id}. Confira o número da reserva em GET /reservas.` };

  if (nome !== reserva.responsavel.trim() && nome !== COORDENACAO) {
    return { status: 403, erro: 'Só quem fez a reserva ou a coordenação pode cancelá-la. Peça a quem reservou ou procure a coordenação.' };
  }
  // Mensagens dos dois 409 fixadas pela SPEC-002.
  if (reserva.status === 'cancelada') return { status: 409, erro: 'Reserva já cancelada' };
  if (new Date(reserva.inicio) <= agora) return { status: 409, erro: 'Reserva já iniciada' };

  return { status: 200, reserva: { ...reserva, status: 'cancelada' } };
}
