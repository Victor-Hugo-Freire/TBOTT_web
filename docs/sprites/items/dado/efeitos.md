# Efeitos: Dado

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Ao entrar numa sala com inimigos.
- **Efeito principal:** Rola um dado (1 a 6, sorteado pela seed, pela sala e pelo andar: o mesmo resultado se salvar e continuar). 1–2: nada. 3: +1 de dano. 4: golpe mais rápido (+0,3). 5: passo ×1,25. 6: os três. Vale até sair da sala e aparece num aviso curto.
- **Efeito secundário ou custo:** Sem custo.
- **Duração:** Até sair da sala.
- **Efeito visual:** Sem folha: o aviso com o número que saiu é desenhado pelo jogo.
- **Sinergias:** Soma com os outros itens de dano, de golpe e de passo. Salas sem inimigos não rolam.
- **Riscos de bug ou de desequilíbrio:** Depende da sorte: em um terço das salas não dá nada.
- **Como testar no jogo:** Entrar numa sala com inimigos: sai um aviso "Dado: n" e o bônus (se houver) aparece no dano ou na velocidade.
