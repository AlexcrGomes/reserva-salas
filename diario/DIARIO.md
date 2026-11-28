# Diário de bordo do grupo

Uma entrada por aula. Vale 20% da nota e é avaliado pela **honestidade**, não pela ausência de erro.
Quem não registra o erro, repete o erro.

- **Grupo:** <nomes>
- **Tema do projeto:** reserva-salas
- **Ferramenta(s):** Claude Code

---

## Entrada 3 · Aula 3 (Lab 3, até o slide 54) · 28/11/2026

**O que pedimos ao agente (os 3 prompts mais importantes, copiados):**
1. "analisando o repositorio verifique onde eu parei e se eu fiz algo errado"
2. "quero primeiro corrigir o que esta errado e depois parar na aula 3 [...] pare no slide 55"
3. "no slide 58 tem 3 desafios, me mostre o passo a passo de como fazer cada um deles"

**3 acertos do agente:**
- Achou o ponto exato onde paramos: SPEC-001 pronta (CA-1, CA-2, CA-3) com 15 testes verdes, SPEC-002 escrita e sem código.
- Confirmou que nenhum teste foi alterado ou apagado, que não há segredo no repositório e que o hook de git está ligado (`core.hooksPath=.githooks`).
- Seguiu o fluxo do Lab 3: reforçou o teste, mostrou o **vermelho** (2 falhas), corrigiu o código, voltou ao verde (15/15) e chamou o `revisor`, que aprovou.

**Erros do agente (pelo menos 1, com evidência):**
- A mensagem do 409 (CA-2) ficou fora do padrão da skill `mensagem-de-erro`: mostrava o horário em UTC e só dizia "Conflito", sem dizer o que fazer. O teste só conferia `/conflito/i`, então passou verde mesmo assim. Evidência: ao exigir o texto novo, o teste falhou com `Conflito: lab-1 já reservada de 2026-12-01T17:00:00.000Z a 2026-12-01T19:00:00.000Z`. A mensagem do 400 de reserva no passado também não dizia o que fazer.
- Ainda não virou lição: candidato a `docs/licoes/L-01-….md` (teste que confere só uma palavra deixa passar mensagem ruim).

**O que nós decidimos (e o agente não podia decidir):**
- O texto exato do 409: `O lab-1 já está reservado em 01/12/2026 das 14:00 às 16:00. Escolha outro horário ou outra sala.` (em -03:00, sem o nome de quem reservou). Registrado no CA-2 da SPEC-001.
- Corrigir antes de avançar e parar no slide 55 (Lab 3, Passo 4), para continuar o resto manualmente.

**Custo e tempo:** <preencher com /cost> · <minutos>

**O que faríamos diferente:**
- Criar a skill `mensagem-de-erro` antes de escrever a mensagem do CA-2, e já exigir o texto completo no teste em vez de uma palavra.
- Fechar e publicar a SPEC-001 (push e PR para a `main`) antes de começar a SPEC-002; hoje a `spec-002-cancelar` está empilhada sobre a `spec-001-ca3-ca2` e nada foi enviado ao GitHub.
