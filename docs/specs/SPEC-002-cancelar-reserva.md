# SPEC-002 · Cancelar reserva

- **Situação:** aprovada
- **Dono:** coordenação do curso

## Problema
Quando uma aula é cancelada, a reserva da sala continua valendo e o horário fica preso:
ninguém consegue reservá-lo, porque a API recusa com conflito (CA-2 da SPEC-001).
Hoje não existe forma de desfazer uma reserva.

## Quem usa
Professores (cancelam as próprias reservas) e coordenação (cancela qualquer reserva).
Cerca de 80 professores, 3 salas.

## Interface
- `POST /reservas/:id/cancelar` com corpo `{ "solicitante": "prof.ana" }`.
- Toda reserva passa a ter `status`: nasce `"ativa"` (o `POST /reservas` da SPEC-001 passa a devolver
  esse campo) e, ao ser cancelada, vira `"cancelada"`.
- A reserva cancelada **não é apagada**: continua aparecendo em `GET /reservas`.
- O `solicitante` é comparado depois de tirar os espaços das pontas, e maiúsculas contam:
  `" prof.ana "` é a prof.ana; `"Prof.Ana"` não é.
- Quando mais de um erro se aplica, vale o primeiro desta ordem:
  400 (entrada) → 404 (id) → 403 (solicitante) → 409 "Reserva já cancelada" → 409 "Reserva já iniciada".

## Critérios de aceite
Em todos os critérios, salvo quando dito outro horário: agora são 08h de 01/12/2026 (`-03:00`)
e existe a reserva `id 1` do lab-1, das 14h às 16h do mesmo dia, feita pela prof.ana.

- **CA-1** · Dado a reserva 1 ativa, quando a prof.ana pede o cancelamento, então recebe 200
  com a reserva e `status: "cancelada"`; e `GET /reservas` mostra a reserva 1 como cancelada.
- **CA-2** · Dado a reserva 1 cancelada, quando o prof.bruno pede o lab-1 das 14h às 16h,
  então recebe 201: reserva cancelada não conta como conflito. E, dado essa nova reserva ativa,
  quando outra pessoa pede o lab-1 das 15h às 17h, então recebe 409: reserva ativa continua contando.
- **CA-3** · Dado que agora são 14h (`inicio <= agora`), quando a prof.ana pede o cancelamento,
  então recebe 409 com a mensagem "Reserva já iniciada". Borda: às 13h59 o cancelamento é aceito (200).
  Vale também para a coordenação e para reservas que já terminaram.
- **CA-4** · Dado a reserva 1 ativa, quando o `solicitante` é "prof.bruno", então recebe 403 e a reserva
  continua ativa; quando o `solicitante` é "coordenacao", então recebe 200.
- **CA-5** · Dado um id que não existe (ou que não é número), quando peço o cancelamento, então recebo 404.
- **CA-6** · Dado a reserva 1, quando o `solicitante` está vazio, só com espaços ou ausente, então recebo 400.
- **CA-7** · Dado a reserva 1 já cancelada, quando peço o cancelamento de novo, então recebo 409
  com a mensagem "Reserva já cancelada".

## Fora de escopo
- Login e autenticação. O `solicitante` é declarado no pedido e a API confia nele (ver Riscos).
- Notificação, inclusive por e-mail.
- Reserva recorrente e aprovação.
- Desfazer um cancelamento.
- Cancelar só parte do horário.
- Filtrar `GET /reservas` por status.
- Registrar quem cancelou e quando (`canceladaPor`, `canceladaEm`).
- Apagar de vez reservas canceladas.

## Riscos e perguntas
- Sem login, qualquer pessoa pode informar outro nome no `solicitante`. O risco foi aceito até existir autenticação.
- A coordenação é identificada pelo valor fixo `"coordenacao"`. Hoje nada impede criar uma reserva com
  `responsavel: "coordenacao"`; o risco foi aceito pelo mesmo motivo do item acima.
- Fuso horário: todas as datas em ISO 8601 com fuso (ex.: `-03:00`).
- Como nenhuma reserva é apagada, o `id = reservas.length + 1` continua único.
