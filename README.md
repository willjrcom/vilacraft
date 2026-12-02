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

## Primeira etapa multiplayer

- Cadastro por apelido e senha (bcrypt), sessões HTTP-only e cookies same-site.
- Condomínios privados de até 40 membros, com 40 terrenos e escolha de lote. Cadastros sem convite criam uma nova vila. O mapa 2.5D usa os mesmos 40 terrenos do jogo; três avenidas e duas vias laterais conectam os quatro quarteirões. A migração adiciona A/B preservando os lotes N/S, seus proprietários e revisões.
- Compartilhamento por link; convites de edição com aceite/recusa, cancelamento e revogação.
- Estado por terreno com revisão otimista e validação geométrica no servidor.
- WebSocket para presença e movimentos dos jogadores com interpolação; restauração da última posição válida ao entrar.
- Avatar opcional com foto recortada, troca e remoção, disponível apenas aos membros da mesma vila.
- Menu de catálogo independente da barra de controles.
- Modo local permanece disponível quando o servidor não está acessível.

**Ainda em validação:** experiência em múltiplos dispositivos reais e desempenho
com 40 renderizações simultâneas. O teste automatizado verifica a comunicação
entre 40 conexões WebSocket, não o desempenho gráfico. Pendem a divisão das
ruas em quarteirões e a simulação sincronizada dos animais/NPCs. Nesta versão,
a casa-modelo N3 aparece em todos os condomínios; deve ser diferenciada por vila
antes da liberação pública definitiva. Nunca use o banco de produção para testes.

## Privacidade

O repositório público usa rostos genéricos em 3D. Retratos pessoais não são
versionados nem incluídos na imagem Docker. Fotos opcionais enviadas pelo usuário
são armazenadas no banco como JPEG 128×128, sem metadados, com acesso autenticado
restrito à vila e remoção disponível. Não solicite nome civil ou e-mail
das crianças. Configure HTTPS no Dokploy e mantenha a URL do banco exclusivamente
como segredo de ambiente.
