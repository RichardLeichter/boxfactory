# BoxFactory

Jogo de fábrica em blocos, visão de cima: extraia minério, ligue esteiras e máquinas, gere energia e suba do nível 1 (água) ao 7 (vazio). Criado por r_leichter.

## Máquinas

- **Mineradora** — sobre um nó de minério, extrai o recurso e joga na esteira de saída.
- **Fornalha** — funde minério em lingote (ferro, cobre, ouro, titânio).
- **Construtora** — fabrica a receita escolhida no painel: placa, fio, parafuso, placa reforçada, cabo, estrutura modular, circuitos.
- **Montadora** — receitas de 3 ingredientes: liga de titânio, célula de urânio, bateria, computador quântico.
- **Montadora avançada** — o Núcleo da Fábrica (nível 7).
- **Triturador** — minério vira pó, que rende mais lingotes na fornalha.
- **Fornalha de arco** — aço e vidro temperado.
- **Acelerador de partículas** — matéria exótica, cristal e lente viram antimatéria (nível 7).
- **Refinaria** — petróleo vira plástico, borracha ou combustível.
- **Bomba d'água** — na margem de um lago, enche os canos.
- **Extrator de petróleo** — sobre um lago de petróleo, bombeia para canos e tanques.
- **Gerador a água (N1)** — 15 MW recebendo água por cano.
- **Gerador a carvão (N2)** — 30 MW queimando carvão.
- **Gerador a óleo (N3)** — 50 MW queimando petróleo cru por cano.
- **Gerador a combustível (N4)** — 90 MW queimando combustível refinado.
- **Reator nuclear (N5)** — 250 MW com célula de urânio e água de resfriamento; deixa resíduo.
- **Reator de fusão (N6)** — 600 MW queimando cristal de energia.
- **Gerador do vazio (N7)** — 1.500 MW queimando antimatéria.
- **Painel solar (N3)** — até 25 MW ao meio-dia, zero à noite.
- **Bateria N1/N2/N3** — guarda o excedente da rede e devolve quando ela aperta; nível maior guarda mais, devolve mais MW e perde menos (eficiência 85%/92%/97%; forçando no máximo, gasta um pouquinho mais).
- **Poste de energia** — máquinas dentro do raio funcionam se o poste estiver ligado por cabo a um gerador. O poste grande tem raio e alcance maiores.
- **Cabo de energia** — liga postes e geradores, formando redes separadas com produção e consumo próprios.
- **Esteira** — arraste traçando o caminho, com curvas; níveis 2, 3 e 4 são mais rápidos.
- **Divisor de esteira** — uma entrada repartida para três saídas.
- **Misturador de esteira** — até três entradas juntadas numa saída.
- **Elevador de carga** — esteira ou cano elevado que cruza outra linha por cima, sem misturar.
- **Cano** — leva água ou petróleo (sem misturar) entre bomba/extrator, tanques, refinaria e geradores.
- **Baú de armazenamento** — guarda itens da esteira; o estoque paga construções.
- **Silo grande** — 2×2, guarda até 5.000 itens e devolve pela saída.
- **Tanque / tanque grande** — guardam 200 / 2.000 de água ou petróleo.
- **Central de estoque** — centrais compartilham o mesmo estoque, acessível de qualquer uma; guarda tudo e paga construções.
- **Depósito de resíduo** — guarda até 500 resíduos nucleares.
- **Estação de drone** — trabalha em pares nomeáveis (A com A, B com B): itens voam só entre estações do mesmo par e saem pela seta.
- **Terminal de entregas** — recebe os pedidos de entrega, sem prazo, só recompensa.
- **Robô ajudante** — leva combustível a geradores famintos e esvazia máquinas cheias para o armazenamento.
- **Trilho** — arraste traçando a linha férrea, com curvas; o trem anda sobre ele.
- **Estação de trem** — carga ou descarga: um trem por linha leva até 50 itens entre estações e as esteiras ligadas a elas.
