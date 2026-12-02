# Efeitos: Guitarra

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Segurar a seta de ataque até a barra encher.
- **Efeito principal:** Segurar a seta NÃO bate: a barra de carga (um relógio pequeno ao lado da cabeça) enche em 1 s. Quando enche, o acorde sai na hora num cone de 300 u (45 graus para cada lado) com dano ×3.
- **Efeito secundário ou custo:** Soltar a seta antes de a barra encher cancela a carga: nenhum golpe sai. Se a seta continuar apertada depois do acorde, a carga recomeça. Decisão do Victor (2026-12-01): a Guitarra SOMA com os outros itens que trocam o golpe (como o Barril).
- **Duração:** Carga de 0 a 1 s.
- **Efeito visual:** Um leque dourado abre na direção do acorde (por código).
- **Sinergias:** O acorde é um golpe completo e SOMA com todos os outros itens (2026-12-01): conta no ritmo dos golpes (Estalinhos, Estilingue, Coco), pode ser crítico (Lupa), emboscada (Capuz), raio (Elixir), bater para trás (Retrovisor), girar (Bambolê), lançar a banana, rolar (Barril), soltar a rolha e o eco, e cada acerto leva veneno, medo, puxão, marca, a luz do God e o respingo do Sabor. O dano de ×3 multiplica a soma de todos os bônus de dano do golpe (Dicionário, Colher de Pau, crítico...).
- **Riscos de bug ou de desequilíbrio:** Item [difícil]: rende pouco no uso comum e muito com mira e tempo.
- **Como testar no jogo:** Segurar a seta até a barra encher: leque dourado e 9 de dano no alvo de treino. Soltar antes: nada acontece. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
- **Parede da Adega e obstáculos (2026-12-01):** o acorde conta como golpe nos obstáculos: quebra e rola o que está no caminho, bate no tambor do chefe e abre a parede secreta da Adega (uma batida por acorde, 3 acordes abrem, com a sala limpa e perto da marca, como o golpe normal).
- **Com o Arpão:** o acorde vira um raio: o alcance sobe de 300 para 480 u (metade do aumento da estocada) e o cone fecha de 45 para 22,5 graus para cada lado.
