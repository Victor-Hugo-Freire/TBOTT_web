# Efeitos: Guitarra

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Segurar a seta de ataque até a barra encher.
- **Efeito principal:** Segurar a seta NÃO bate: a barra de carga (um relógio pequeno ao lado da cabeça) enche em 1 s. Quando enche, o acorde sai na hora num cone de 300 u (45 graus para cada lado) com dano ×3.
- **Efeito secundário ou custo:** Soltar a seta antes de a barra encher cancela a carga: nenhum golpe sai. Se a seta continuar apertada depois do acorde, a carga recomeça. Decisão do Victor (2026-12-01): a Guitarra SOMA com os outros itens que trocam o golpe (como o Barril).
- **Duração:** Carga de 0 a 1 s.
- **Efeito visual:** Um leque dourado abre na direção do acorde (por código).
- **Sinergias:** O acorde passa pelo caminho de acerto do golpe: God solta a luz e Sabor o respingo. Bumerangue e Bambolê: o golpe normal do meio golpe vale com eles.
- **Riscos de bug ou de desequilíbrio:** Item [difícil]: rende pouco no uso comum e muito com mira e tempo.
- **Como testar no jogo:** Segurar a seta até a barra encher: leque dourado e 9 de dano no alvo de treino. Soltar antes: nada acontece. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
