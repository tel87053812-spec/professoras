# Professoras — Laurinha e Elisa

App de conversação por voz para treinar inglês e espanhol com duas professoras de IA:

- **Laurinha 😤**: exigente e dramática. Dá bronca teatral quando você erra, comemora exagerado quando acerta.
- **Elisa 😊**: paciente e carinhosa. Corrige com calma.

Usa o **Gemini Live** (voz em tempo real do Google). É um web app instalável no iPhone: abra no Safari e use **Compartilhar → Adicionar à Tela de Início**.

## Configuração

1. Crie uma chave em https://aistudio.google.com/apikey.
2. No app, toque em ⚙️ e cole a chave. Ela fica salva só no aparelho.
3. Escolha a professora, o idioma, o nível e o assunto, e toque em **Começar aula**.

## Ajustar o jeito das professoras

Edite `personas.js`: os textos de personalidade, os níveis e os assuntos. As vozes podem ser trocadas em Ajustes.

## Observações

- Na camada gratuita do Gemini, os dados podem ser usados pelo Google para melhorar os produtos. Na camada paga, não.
- Limite de minutos por dia configurável em Ajustes (padrão 15).
- A chave fica no aparelho, o que é aceitável para uso pessoal. Para vender como produto, a chave precisa ir para um servidor que gera tokens temporários.
- Ao publicar mudanças, troque a versão em `sw.js` (`CACHE`) e em `app.js` (`VERSAO`).
