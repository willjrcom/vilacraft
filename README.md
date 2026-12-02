# VilaCraft

Jogo 3D de construção e convivência. A Casa do Gazalzão é a primeira casa da vila.

## Estado atual

Base jogável importada da versão 44: exploração 3D/2D, construção, móveis, animais, escadas, piscinas e controles para computador e celular. **Ainda é uma versão local/single-player:** os mapas são salvos no navegador. PostgreSQL, autenticação, condomínios com 20 terrenos e multiplayer serão implementados em etapas posteriores.

## Executar

```sh
docker build -t vilacraft .
docker run --rm -p 8080:80 vilacraft
```

Ou sirva o diretório `frontend/` com um servidor HTTP. Abra http://localhost:8080. Three.js é carregado pelo CDN indicado no HTML.

## Privacidade

O repositório público usa rostos genéricos em 3D. Os retratos pessoais não são versionados. Para um ambiente privado autorizado, arquivos `rosto-*.webp` podem ser disponibilizados no caminho `frontend/assets/` sem adicioná-los ao Git.

## Próximos passos

- Backend autenticado com PostgreSQL e WebSocket.
- Condomínios independentes, terrenos individuais e permissões por convite.
- Personagens personalizados e presença em tempo real.
- Persistência de objetos por proprietário, migrações e deploy no Dokploy.
