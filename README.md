# VilaCraft

Jogo de construção e convivência. A Casa do Gazalzão é a primeira casa da vila.
A engine Three.js continua no frontend; Go fornece API, WebSocket e arquivos estáticos.

## Desenvolvimento

```sh
cp .env.example .env
# Aponte DATABASE_URL para um PostgreSQL de desenvolvimento.
set -a; . ./.env; set +a
(cd backend && go build -o ../vilacraft-server .)
./vilacraft-server
```

O servidor aplica o esquema em `backend/schema.sql` ao iniciar. Use uma base isolada
de desenvolvimento. Não execute este fluxo contra a base de produção durante testes.

```sh
cd backend
go test ./...
go vet ./...
# Integração (somente PostgreSQL descartável):
TEST_DATABASE_URL=postgresql://test:test@localhost:5432/vilacraft_test?sslmode=disable go test -v ./...
```

## Docker e Dokploy

```sh
docker build -t vilacraft .
docker run --rm --env-file .env -p 8080:80 vilacraft
```

No Dokploy, configure a aplicação Docker com `ghcr.io/willjrcom/vilacraft:latest`,
porta interna 80 e `DATABASE_URL` no ambiente do container. O GitHub Actions executa
os testes (incluindo integração com PostgreSQL descartável e 40 WebSockets), publica a imagem e chama `DOKPLOY_WEBHOOK_PROD` somente após o build.

### Limite de construção por terreno

No **Environment** da aplicação VilaCraft no Dokploy, defina
`MAX_OBJECTS_PER_LOT=3000` (padrão: 3000; valores aceitos: 1 a 10000).
Salve e faça um redeploy/recrie o container para aplicar. Cada terreno tem
seu próprio limite de objetos personalizados (inclui paredes, pisos, móveis
e animais; não é uma cota compartilhada pela vila). Uma peça modular salva
como um objeto conta uma vez. O jogo lê a capacidade do servidor e avisa quando
ela é alcançada. Reduzir o limite não trunca construções existentes: é possível
editar ou remover objetos, mas não aumentar a quantidade acima da cota.
O limite independente de 24 animais por terreno permanece.

### Carregamento, consumo de dados e catálogo versionado

A abertura mostra os bytes recebidos conforme as métricas de rede do navegador
(estimativa, não medição da operadora), além do progresso dos modelos 3D.
O HTML inicial, o estado da vila e os recursos grandes usam compressão gzip.

O build Docker gera **`/asset-versions.json`**, com a identidade SHA-256
abreviada de cada arquivo e uma versão por tipo de objeto do catálogo.
Os modelos de peças são módulos em `frontend/models/`: diferentes tipos
com geometria em comum podem compartilhar a implementação. O catálogo, o
código do jogo, o CSS, os módulos, os modelos GLB e as imagens são arquivos
independentes. Um import map liga cada dependência à sua URL com hash.
Alterar somente um modelo não altera a URL da engine nem de outros modelos.

A navegação, o manifesto de versões, o service worker e as APIs privadas
continuam online e sem cache permanente. Recursos públicos com o hash correto
recebem `Cache-Control: public, max-age=31536000, immutable`; arquivos sem hash
são revalidados com ETag. URLs de versões antigas ausentes no servidor não
recebem o conteúdo atual sob um hash antigo. Não há instalação offline nem
cache de dados privados; o navegador pode descartar seu cache por falta de
espaço.

Para gerar localmente a mesma estrutura que o Docker utiliza:

```sh
node scripts/build-frontend.mjs frontend /tmp/vilacraft-frontend
```

O arquivo `asset-versions.json` resultante permite comparar dois builds e
identificar as peças alteradas. O servidor continua a fornecer o estado e
as permissões dos terrenos separadamente. Carregar recursos estáticos por
versão não é o mesmo que enviar o mundo por regiões: essa última otimização
exigiria sincronização incremental de terrenos e prevenção de conflitos.

## Primeira etapa multiplayer

- Cadastro por apelido e senha (bcrypt), sessões HTTP-only e cookies same-site. Menu de conta separado em Meu perfil, Meus amigos (moradores da vila, online/offline) e Minha vila. O nome de exibição pode ser alterado sem mudar o login. Permite retornar ao menu principal ou sair da conta.
- Condomínios privados de até 40 membros, com 40 terrenos e escolha de lote. Cadastros sem convite criam uma nova vila. O mapa 2.5D usa os mesmos 40 terrenos do jogo; três avenidas e duas vias laterais conectam os quatro quarteirões. A migração adiciona A/B preservando os lotes N/S, seus proprietários e revisões.
- Compartilhamento por link; convites de edição com aceite/recusa, cancelamento e revogação.
- Estado por terreno com revisão otimista e validação geométrica no servidor.
- WebSocket para presença e movimentos dos jogadores com interpolação; restauração da última posição válida ao entrar.
- Avatar opcional com foto recortada, troca e remoção, disponível apenas aos membros da mesma vila.
- Menu de catálogo independente da barra de controles.
- Modo local permanece disponível quando o servidor não está acessível.

## Nova etapa — personagens, PWA e editor

- A Casa do Gazalzão permanece somente na primeira vila (migração escolhe a vila mais antiga). Outras vilas recebem N3 vazio, sem remover os objetos de jogadores.
- Moradores e avatares com geometria refinada; os seis recortes originais autorizados pelo dono acompanham o backend. O acesso dentro do jogo fica restrito à vila original.
- Sincronização efêmera de posições dos animais e NPCs por um líder eleito por vila, com interpolação; portas reagem aos jogadores próximos. Objetos carregados são transmitidos somente com permissão no terreno. O servidor continua a validar edições persistentes por revisão.
- PWA exclusivamente online: manifesto e ícones para instalar na tela inicial, com atualizações do service worker. Não há cópia offline, pré-download de recursos nem modo local jogável. Caches de versões anteriores são removidos na ativação. A entrada exige conexão à vila e personagem 3D preparado; uma interrupção da conexão pausa o jogo até reconectar.
- Minimapa, qualidade gráfica, iluminação dia/fim de tarde/noite, cor e dimensões na prévia, duplicação de objetos de catálogo e histórico de edições da sessão por terreno com proteção contra concorrência.
- Configure `PUBLIC_BASE_URL=https://seu-dominio` para a prévia pública nas redes sociais.

### Acabamentos, edição e passeio pela vila

- Na prévia do catálogo, **Acabamentos e medidas** oferece cor e textura. O acabamento opcional é salvo no JSON do objeto no PostgreSQL, sem alterar os registros antigos.
- Ao pegar um item do catálogo, **Editar** permite revisar medidas, cor, acabamento e posição; cancelar conserva o original e confirmar mantém o ID. As permissões e a revisão do terreno continuam sendo verificadas no servidor.
- Na rua, **Veículos** (V) abre a escolha entre bicicleta e carro temporários. WASD ou joystick para dirigir; Espaço ou botão Frear para frenagem; V ou Sair para desembarcar. O veículo não é um objeto persistente nem altera o terreno de outra pessoa. Outros jogadores recebem seu tipo por WebSocket; o servidor verifica que sua posição e área de ocupação estão nas vias.
- Na caminhada, grupos de cada terreno são ocultados fora da distância configurada de acordo com a qualidade gráfica; a visão 2D/3D continua mostrando a vila inteira. As colisões permanecem ativas independentemente da distância de renderização.

### Encaixes e histórico de construção

- Paredes, portas e coberturas de piso criadas pelo catálogo podem alinhar seus contornos automaticamente com peças vizinhas do mesmo terreno e nível. A prévia indica o encaixe automático, que permanece sempre ativo.
- O histórico de desfazer/refazer fica salvo no navegador, com até 20 ações por pilha, separado por conta/vila ou mapa local. Não contém credenciais nem fotos. Pode perder as entradas antigas ao atingir o limite de armazenamento, limpar dados do navegador ou mudar de aparelho.
- A mobília continua persistida no PostgreSQL; o histórico local só permite desfazer uma revisão que ainda coincida com o estado autorizado do servidor. Alterações concorrentes invalidam o histórico daquele terreno. A sincronização do histórico entre aparelhos é uma melhoria futura.

### Iluminação da vila

No fim de tarde e à noite, os postes emitem luz quente e projetam um brilho suave nas vias. O efeito no chão usa uma única geometria instanciada; durante a caminhada, até duas luzes locais na qualidade média ou três na alta iluminam objetos próximos, sem sombras dinâmicas adicionais. Na qualidade baixa, somente o brilho instanciado permanece. A neblina acompanha a cor do céu.

### Rostos originais no Dokploy

Os seis recortes WebP autorizados pelo proprietário estão em `backend/house-portraits/` e são embarcados no executável Go. A imagem Docker os inclui automaticamente; não é necessário configurar volume. Como o repositório é público, os recortes também podem ser visualizados diretamente no GitHub. As fotos completas não são incluídas.

O acesso dentro do jogo continua autenticado, limitado aos membros da vila original, com `no-store`. Para substituir um retrato sem modificar o código, monte opcionalmente um diretório em `/app/private-portraits` somente leitura, com acesso de leitura para UID 10001 e `PORTRAIT_DIR=/app/private-portraits`. Se um arquivo não estiver disponível ou for inválido, o jogo usa o recorte embarcado.

**Ainda em validação:** testes em dispositivos físicos Android/iOS, desempenho gráfico com vilas muito cheias, sincronização de todos os estados de animação e interações especiais, e encaixes de módulos complexos e histórico sincronizado entre aparelhos. O teste automatizado com 40 conexões WebSocket não mede o desempenho gráfico. Nunca use o banco de produção para testes.

## Privacidade

Somente os seis recortes originais de NPCs autorizados pelo proprietário estão no repositório público e na imagem Docker. As fotos dos avatares dos jogadores não são versionadas nem incluídas na imagem. Fotos opcionais enviadas pelo usuário
são armazenadas no banco como JPEG 128×128, sem metadados, com acesso autenticado
restrito à vila e remoção disponível. Não solicite nome civil ou e-mail
das crianças. Configure HTTPS no Dokploy e mantenha a URL do banco exclusivamente
como segredo de ambiente.

### Janelas avulsas
Na categoria **Janelas**, escolha uma janela avulsa ou panorâmica e mire numa
parede sólida existente (normal, curta ou de tijolinhos). O encaixe é automático,
inclusive entre dois módulos contíguos e em outros pavimentos. O vão é aberto
de verdade no modelo e na colisão, sem alterar o tamanho, a cor ou o acabamento
da parede. A esquadria é independente e pode ser personalizada, movida ou excluída.
Ao retirar a janela, a parede recupera seu fechamento; para mover uma parede
com janelas, retire-as primeiro. As janelas antigas com parede continuam disponíveis.

### Painel administrativo — /admin

O painel é separado do jogo. No Dokploy, abra a própria aplicação VilaCraft (não
o banco de dados), em **Environment**, defina `ADMIN_PASSWORD` com uma senha privada
de 12–72 bytes (prefira pelo menos 12 caracteres ASCII, não use `admin`) e salve.
Faça um novo **Deploy** para recriar o contêiner com a variável atualizada: apenas
recarregar a página ou reiniciar o contêiner existente pode não aplicar a mudança.
Acesse `/admin` com usuário `admin` e a senha configurada, exatamente como foi salva.
Sem uma senha válida, o painel permanece desativado; a tela e os logs indicam o
motivo (variável ausente, curta demais ou longa demais), sem revelar seu valor.
Para testes locais diretos via localhost, `ADMIN_DEV_MODE=1` sem `ADMIN_PASSWORD`
permite `admin/admin`; não use esse modo em produção.

- A aba **Casa principal** mostra todos os jogadores e permite liberar ou bloquear
  visitas à Casa do Gazalzão por um controle individual com confirmação.
  Um segundo controle, **Edição**, permite liberar ou bloquear a construção e a
  edição da mobília para um jogador que já tenha acesso à casa. A edição não
  transfere a propriedade, e bloqueá-la não impede a visita.
- A aba **Terrenos e construções** separa as ações de atribuição, transferência e exclusão.
- A casa principal fica no terreno N3 da vila original; o proprietário mantém acesso.
  A migração preserva os acessos existentes uma única vez. Novos moradores só entram
  nela mediante autorização explícita no painel. Revogar também remove convites
  e permissões de edição da casa. Autorizar visita não dá permissão de editar
  ou assumir a propriedade do terreno original.
- As outras vilas são independentes: a autorização da casa principal é exclusiva
  dos moradores da vila original. Alterações de terrenos respeitam a vila do jogador.
- A troca de terreno utiliza a mesma validação e translação do jogo, incluindo
  restauração de construção guardada. A casa original não pode ser movida ou apagada.
- Excluir uma construção mantém a conta e o terreno e guarda o registro anterior
  na tabela `admin_construction_backups` para recuperação administrativa no banco.
- A sessão do painel é independente, com cookie HttpOnly, política SameSite Strict,
  duração de oito horas e limite de tentativas de login.

### Construção em sequência e acabamento coletivo

Todo novo item permanece selecionado após confirmar a colocação, com seus ajustes de tamanho, orientação e acabamento. Use **Concluir** para encerrar ou a seta ao lado do nome para retornar à categoria do catálogo. Mover um objeto já existente não cria cópias.

No segundo andar, mire na superfície ou junto à borda da laje para encaixar paredes ou cercas. O encaixe preserva o módulo longitudinal e recua metade da espessura da peça para garantir apoio, sem bloquear a abertura da escada. Se o corrimão existente avançar sobre a borda, o encaixe procura um pequeno recuo para não sobrepor as peças. A piscina no térreo não impede esse encaixe elevado.

Para modificar paredes ou pisos em conjunto, mire numa peça, escolha **Editar** e depois **Selecionar vários**. Marque as demais pela mira ou use **Parede inteira**/**Área conectada**. As peças marcadas recebem contorno verde; **Editar selecionados** permite aplicar cor e/ou acabamento de uma vez. A seleção respeita o terreno e a altura das peças, preserva posição, tamanho, orientação e aberturas, e registra uma única alteração no histórico.
