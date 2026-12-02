# VilaCraft — próximas entregas

## Interface aprovada
- [x] Seletor de terrenos em mapa 2.5D isométrico: 40 lotes, livres em verde com volume transparente, ocupados em cinza/vermelho com nome de proprietário, seleção destacada e confirmação explícita. Permitir explorar como visitante; verificar disponibilidade no servidor ao confirmar.
- [x] HUD móvel com identidade visual consistente, joystick flutuante, botões ergonômicos de pular, agachar e correr, ações contextuais, barra superior compacta e tela cheia. Manter controles do computador.
- [x] Validação inline do login e cadastro, sem pop-ups nativos do navegador.

## PWA e identidade visual
- [ ] Criar logotipo e ícones próprios, incluindo tamanhos 192 e 512 e versão maskable.
- [ ] Revisar manifest, nome, tema, tela de instalação e suporte a tela cheia/standalone.
- [ ] Service worker com cache versionado apenas de recursos públicos estáticos; nunca armazenar sessões, fotos privadas ou respostas da API no cache.
- [ ] Metadados Open Graph (título, descrição, imagem, URL canônica) para compartilhamento no WhatsApp e outras plataformas. Imagem específica atraente para a prévia.
- [ ] Validar instalação Android/iOS, atualização segura e comportamento offline.

## Evolução do jogo
- [ ] Sincronizar animais, NPCs, portas e objetos carregados.
- [x] Quatro fileiras de terrenos, três avenidas, duas vias laterais e portaria; expansão aditiva no PostgreSQL sem mover coordenadas existentes.
- [x] Remover seletor de níveis e liberar filtros restritos ao próprio terreno.
- [ ] Evoluir materiais, paisagismo e iluminação mantendo desempenho móvel.
- [ ] Casa do Gazalzão apenas na vila original.
- [ ] Editor avançado (materiais, medidas, duplicação, encaixes, histórico).
- [ ] Segurança, desempenho gráfico e testes em dispositivos reais.

Publicar somente quando Will autorizar expressamente o próximo push.
