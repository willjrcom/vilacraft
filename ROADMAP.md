# VilaCraft — próximas entregas

## Interface aprovada
- [x] Seletor de terrenos em mapa 2.5D isométrico: 40 lotes, livres em verde com volume transparente, ocupados em cinza/vermelho com nome de proprietário, seleção destacada e confirmação explícita. Permitir explorar como visitante; verificar disponibilidade no servidor ao confirmar.
- [x] HUD móvel com identidade visual consistente, joystick flutuante, botões ergonômicos de pular, agachar e correr, ações contextuais, barra superior compacta e tela cheia. Manter controles do computador.
- [x] Validação inline do login e cadastro, sem pop-ups nativos do navegador.
- [x] Menu de perfil com três abas, foto circular, nome de exibição editável, lista de moradores online/offline, permissões e ações de conta.
- [ ] Permitir trocar de terreno disponível por fluxo confirmado, preservando o vínculo da conta e definindo o destino da construção anterior.

## PWA e identidade visual
- [x] Criar logotipo e ícones próprios, incluindo tamanhos 192 e 512 e versão maskable.
- [x] Revisar manifest, nome, tema, tela de instalação e suporte a tela cheia/standalone.
- [x] Service worker com cache versionado apenas de recursos públicos estáticos; nunca armazenar sessões, fotos privadas ou respostas da API no cache.
- [x] Metadados Open Graph (título, descrição, imagem, URL canônica) para compartilhamento no WhatsApp e outras plataformas. Imagem específica atraente para a prévia.
- [x] Validar shell offline e ausência de fotos/API no cache em Chromium.
- [ ] Validar instalação Android/iOS físicos e atualização segura.

## Evolução do jogo
- [x] Sincronizar posições de animais e NPCs, portas por proximidade e objetos carregados.
- [ ] Sincronizar estados detalhados (poses, saltos, interações especiais e animais originais carregados), testar troca de líder e reconexão visual em múltiplos dispositivos.
- [x] Quatro fileiras de terrenos, três avenidas, duas vias laterais e portaria; expansão aditiva no PostgreSQL sem mover coordenadas existentes.
- [x] Remover seletor de níveis e liberar filtros restritos ao próprio terreno.
- [x] Acabamentos procedurais de MDF, madeira, linho, mármore, cimento e metal, com amostras de cor.
- [x] Iluminação noturna dos postes, brilho por instâncias e iluminação próxima com orçamento por nível gráfico; ajustar neblina para noite e fim de tarde.
- [ ] Evoluir paisagismo e iluminação interior mantendo desempenho móvel.
- [x] Casa do Gazalzão apenas na vila original.
- [x] Cor e medidas na prévia, duplicação de objetos de catálogo, histórico de edição por lote na sessão.
- [x] Editor avançado: materiais, texturas e revisão de objetos já colocados sem troca de ID; confirmação/cancelamento.
- [x] Encaixe automático opcional de paredes, portas e pisos, respeitando posição, nível, colisões e limites do lote.
- [x] Histórico de desfazer/refazer persistente neste aparelho, separado por conta/vila e mapa local, com proteção por revisão.
- [ ] Histórico sincronizado entre aparelhos (servidor) e encaixes adicionais de módulos complexos.
- [x] Minimapa e iluminação dia/fim de tarde/noite, qualidade gráfica configurável.
- [x] Modelos dos moradores e jogadores refinados; seis recortes autorizados embarcados no backend; acesso no jogo autenticado e restrito à vila original.
- [x] Veículos temporários dirigíveis nas ruas, replicados por WebSocket; renderização por distância e pré-filtro de colisões.
- [ ] Validação de desempenho de veículos e terrenos densos em aparelhos físicos.
- [ ] Segurança, desempenho gráfico e testes em dispositivos reais.

- [x] Substituir os 19 modelos do catálogo e os pets originais por malhas low-poly articuladas; exploração autônoma, pausas variáveis, movimentos de cabeça/cauda, geometria compartilhada e busca de destinos com orçamento de tempo.
- [ ] Conferir a versão 1.1.35 em celulares físicos, vila populosa e sessões simultâneas.

- [x] Compactar ações de objetos em ícones sem rolagem, manter o botão principal no mesmo ponto e retirar o comando manual Devolver, preservando o retorno seguro automático.
- [x] Ajustar escadas à face real das paredes, aos patamares e ao piso superior; separar o revestimento fino da laje sem alterar a altura salva.
- [ ] Validar a versão 1.1.36 na vila real e no celular físico; 155 testes automatizados aprovados.

- [x] Compactar ações contextuais em ícones de mão, soltar/colocar, edição e conclusão, centralizar os desenhos e preservar a posição e as informações acessíveis dos botões (1.1.37).

Publicar somente quando Will autorizar expressamente o próximo push.

- [x] Painel administrativo independente (/admin), com controle de visita à casa principal, troca de terrenos e exclusão confirmada com backup (1.1.38).
- [ ] Configurar senha administrativa no ambiente de produção e validar integração PostgreSQL antes de liberar o painel.

- [x] Aproveitar toda a altura útil de Minha vila no celular deitado, com navegação compacta, prévia ampliada, catálogo rolável separado e Salvar fachada fixo (1.1.39).
- [x] Informar a causa da desativação do painel administrativo (variável ausente ou inválida) na interface e nos logs, sem divulgar credenciais (1.1.39).

- [x] Reorganizar painel admin em abas Casa principal e Terrenos e construções, com controle de acesso liga/desliga por jogador, filtros independentes, confirmação das ações e lista compacta responsiva (1.1.40).

- [x] Rostos low-poly redesenhados, juba do leão atrás dos olhos e focinho, galinha remodelada e galo, pintinho, cabra e capivara no catálogo; animações de cabeça e asas (1.1.41).
- [x] Ícone contextual de confirmar colocação, no lugar do símbolo de download (1.1.41).
- [x] Controle administrativo individual de edição da casa principal, independente das visitas, usando as permissões de edição existentes e sem transferir propriedade (1.1.41).

- [x] Janelas avulsas simples e panorâmicas, encaixe em paredes construídas, abertura real no modelo e nas colisões, restauração ao mover/excluir e validação de suporte pelo servidor (1.1.42).

- [x] Encaixe de paredes, portas e cercas sobre lajes/pisos elevados, com apoio integral e compensação da espessura nas bordas, inclusive acima de piscinas (1.1.43).
- [x] Seleção múltipla pela mira, parede inteira ou área de piso conectada, com cor/acabamento em uma única operação e respeitando terreno, altura e permissões (1.1.43).
- [x] Ripado com réguas de 45 × 65 mm e travessas discretas; construção em sequência para todos os itens do catálogo e seta de retorno à categoria (1.1.43).

- [x] Reconexão por cinco minutos, retorno à casa após expiração e vistas 2D/3D centradas no próprio terreno (1.1.44).

- [x] Controles de colocação sem rolagem interna, menu superior direito oculto durante edição e botão X fixo ao lado de voltar (1.1.45).

- [x] Paredes e cercas encaixam nas duas bordas da abertura de escada e em lajes com revestimento parcial, respeitando colisão real e apoio da base (1.1.46).
- [x] Posicionamento de móveis e objetos em células de 1 × 1 m, inclusive ao recolocar, com rotação e dimensões preservadas; encaixes especiais continuam específicos à superfície (1.1.46).
- [x] Bancada modular, bancada com pia simples/dupla integrada, pia com gabinete e lavatório de coluna (1.1.46).

- [x] Janelas avulsas em sequência: encaixe por célula livre, em paredes contínuas ou blocos individuais, com motivo específico quando bloqueadas; recuperação automática da sincronização após uma gravação rejeitada, mantendo a próxima peça selecionada (1.1.47).

- [x] Paredes e cercas em lajes: encaixe fixo de 1 m por borda, sem passos intermediários; folga única calculada pela geometria da escada e grade independente do acabamento.

- [x] Janela com parede e demais módulos lineares: altura do encaixe recalculada no ponto da grade; motivo real de bloqueio exibido no painel.

- [x] Capacidade de construção ampliada para 3.000 objetos por terreno, com salvamento de até 4 MiB e validação consistente entre cliente e servidor.
