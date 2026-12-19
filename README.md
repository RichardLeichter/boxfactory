# BoxFactory

Jogo de fábrica em blocos, visão de cima: extraia minério, ligue esteiras e máquinas, gere energia e suba do nível 1 (água) ao 7 (vazio). Na criação do mundo dá para escolher o bioma Clássico ou Cavernas (mapa menor, nível máximo 5). Criado por r_leichter.

## Máquinas

- **Mineradora** — sobre um nó de minério, extrai o recurso e joga na esteira de saída.
- **Fornalha** — funde minério em lingote (ferro, cobre, ouro, titânio); quartzo vira silício e bauxita vira alumínio.
- **Construtora** — fabrica a receita escolhida no painel: placa, fio, parafuso, engrenagem, placa reforçada, cabo, motor elétrico, estrutura modular, circuitos, módulos.
- **Montadora** — receitas de 3 ingredientes: liga de titânio, célula de urânio, microprocessador, bateria de lítio, blindagem composta, computador quântico; reprocessa resíduo nuclear em isótopo.
- **Montadora avançada** — o Núcleo da Fábrica (nível 7).
- **Triturador** — 1 minério vira 2 pós; cada pó rende 1 lingote na fornalha.
- **Fornalha de arco** — ferro + carvão viram aço; silício vira vidro temperado.
- **Acelerador de partículas** — matéria exótica (ou isótopo reprocessado), cristal e lente viram antimatéria (nível 7, 350 MW a 100% de carga).
- **Refinaria** — petróleo vira plástico (com enxofre de subproduto), borracha, combustível ou ácido com enxofre e água.
- **Bomba d'água** — na margem de um lago, enche os canos.
- **Extrator de petróleo** — sobre um lago de petróleo, bombeia para canos e tanques.
- **Gerador a água (N1)** — 15 MW recebendo água por cano.
- **Gerador a carvão (N2)** — 30 MW queimando carvão.
- **Gerador a óleo (N3)** — 50 MW queimando petróleo cru por cano.
- **Gerador a combustível (N4)** — 90 MW queimando combustível refinado.
- **Reator nuclear (N5)** — 250 MW com célula de urânio e água de resfriamento; deixa resíduo.
- **Reator de fusão (N6)** — 600 MW queimando cristal de energia.
- **Gerador do vazio (N7)** — 1.500 MW queimando antimatéria.
- **Gerador de lava (Cavernas)** — 40 MW na margem ou dentro da poça de lava, sem combustível; máquinas perto de cristal/lava trabalham aquecidas (medidor de calor).
- **Painel solar (N3)** — até 25 MW ao meio-dia, zero à noite.
- **Bateria N1/N2/N3** — guarda 500/2.500/12.000 MJ e devolve 20/80/300 MW (forçada: 30/120/450 MW, com perda extra); eficiência 85%/92%/97%.
- **Poste de energia** — máquinas dentro do raio funcionam se o poste estiver ligado por cabo a um gerador. O poste grande tem raio e alcance maiores.
- **Cabo de energia** — liga postes e geradores, formando redes separadas com produção e consumo próprios.
- **Esteira** — arraste traçando o caminho, com curvas; N1/N2/N3/N4 levam 1/2,5/5/10 itens por segundo.
- **Divisor de esteira** — uma entrada repartida para três saídas.
- **Misturador de esteira** — até três entradas juntadas numa saída.
- **Elevador de carga** — esteira ou cano elevado que cruza outra linha por cima, sem misturar.
- **Cano** — leva água ou petróleo (sem misturar) entre bomba/extrator, tanques, refinaria e geradores.
- **Baú de armazenamento** — guarda itens da esteira; esteira saindo do baú até uma máquina faz ela puxar os itens guardados. O estoque paga construções.
- **Interruptor** — cada máquina e gerador liga e desliga no painel: desligado não produz, não consome energia nem puxa itens.
- **Silo grande** — 2×2, guarda até 5.000 itens e devolve pela saída.
- **Tanque / tanque grande** — guardam 200 / 2.000 de água ou petróleo.
- **Central de estoque** — centrais compartilham o mesmo estoque, acessível de qualquer uma; guarda tudo e paga construções.
- **Depósito de resíduo** — guarda até 500 resíduos nucleares.
- **Estação de drone** — trabalha em pares nomeáveis (A com A, B com B): itens voam só entre estações do mesmo par e saem pela seta.
- **Terminal de entregas** — recebe os pedidos de entrega, sem prazo, só recompensa.
- **Módulo overclock / de eficiência** — encaixa numa máquina: +50% de velocidade com +40% de energia, ou −30% de energia.
- **Robô ajudante** — leva combustível a geradores famintos e esvazia máquinas cheias para o armazenamento.
- **Trilho** — arraste traçando a linha férrea, com curvas; o trem anda sobre ele.
- **Estação de trem** — carga ou descarga: um trem por linha leva até 50 itens entre estações e as esteiras ligadas a elas.
