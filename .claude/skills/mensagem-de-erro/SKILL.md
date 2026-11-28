---
name: mensagem-de-erro
description: Como escrever mensagem de erro da API neste projeto (diz o que aconteceu e o que fazer, em português, horário em -03:00). Use sempre que for criar ou alterar um `erro` devolvido pela API.
---
# Mensagem de erro no padrão do projeto

## Regras
- Formato: **o que aconteceu** + **o que fazer**, em duas frases curtas. Ex.: `"O fim precisa ser depois do início. Corrija o campo fim."`
- Escreva para quem usa a API (professor, secretaria), em português, sem jargão interno (nada de `NaN`, `undefined`, stack trace, nome de função).
- Cite o valor que causou o erro quando ajudar a corrigir: a sala, o campo, o horário. Nunca exponha dado de outra pessoa (ex.: quem fez a reserva que conflita).
- Horário sempre em `-03:00`, no formato `14:00` (data `01/12/2026` quando precisar). Nunca mostre UTC nem `toISOString()`.
  Sem dependência: `d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })`.
- A mensagem vai no campo `erro` do retorno de `src/reservas.js` (`{ status, erro }`). O `src/app.js` só repassa e não escreve mensagem de regra de negócio.
- Status combina com a causa: 400 entrada inválida · 403 sem permissão · 404 não encontrado · 409 conflito com o estado atual.
- Se a SPEC define o texto, use o texto da SPEC, palavra por palavra. Se não define, proponha e pergunte antes de fixar em teste.

## Modelo
```js
// Ruim: só diz o que aconteceu, e em UTC
return { status: 409, erro: `Conflito: ${r.sala} já reservada de ${r.inicio} a ${r.fim}` };

// Bom: o que aconteceu + o que fazer, horário local, sem dado de terceiros
return {
  status: 409,
  erro: `O ${r.sala} já está reservado das ${hora(r.inicio)} às ${hora(r.fim)}. Escolha outro horário ou outra sala.`,
};
```

## No teste
- Verifique a parte que importa com `assert.match`, não o texto inteiro: `assert.match(r.erro, /já está reservado das 14:00 às 16:00/)`.
- Quando a SPEC fixar o texto exato, aí sim use `assert.equal`.

## Antes de entregar
1. Leia a mensagem como se fosse o professor: ele sabe o que fazer em seguida?
2. Confira que nenhum horário aparece em UTC e que nenhum nome de outra pessoa aparece.
