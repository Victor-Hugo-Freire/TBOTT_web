# Efeitos: Bambolê

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Cada golpe.
- **Efeito principal:** Giro: o golpe vira um giro de 360° e acerta todos os inimigos com a borda do corpo a até 110 u dos pés (quem está dentro do aro; o alcance cresce com a área do golpe, como a Concha Longa), com 70% do dano e o golpe 15% mais lento. Item que muda o golpe: só vale um deles.
- **Efeito secundário ou custo:** Sem custo.
- **Duração:** Só enquanto o golpe dura.
- **Efeito visual:** `giro`: aro colorido no chão, no tamanho do alcance (110 u, e cresce junto com a área do golpe), que anda com o Tung enquanto gira e apaga (5 quadros, 250 ms); o arco branco do golpe original continua para mostrar para onde ele está virado.
- **Sinergias:** Com vários inimigos perto rende bem mais que o golpe normal; contra um só, rende menos. Elixir e Batuta continuam valendo no giro.
- **Riscos de bug ou de desequilíbrio:** Difícil de aproveitar: perde força contra um alvo só e o alcance é curto. Quebra obstáculos em volta (a caixa do golpe é grande).
- **Como testar no jogo:** Cercar 3 inimigos e golpear: os 3 levam 70% do dano. Golpear um só: leva 70%.
