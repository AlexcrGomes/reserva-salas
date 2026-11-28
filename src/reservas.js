// Regras de reserva de salas (SPEC-001).
// Funções puras: recebem os dados e devolvem um resultado { status, reserva | erro }.
// Não leem relógio nem banco por conta própria, por isso são fáceis de testar.
import { salaExiste } from './salas.js';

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
  const conflito = reservas.find(
    (r) => r.sala === pedido.sala && inicio < new Date(r.fim) && fim > new Date(r.inicio),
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
  };
  return { status: 201, reserva };
}
