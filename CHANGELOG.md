# Changelog

## [2.2.2](https://github.com/marlon-bento/v-keycloak-store/compare/v2.2.1...v2.2.2) (2026-12-03)


### Bug Fixes

* concertando uns bugs e melhorando a função de mandar pra alguma rota quando loga ([7558c23](https://github.com/marlon-bento/v-keycloak-store/commit/7558c2304930edeb09fbee29376ecf3918306983))

## [2.2.1](https://github.com/marlon-bento/v-keycloak-store/compare/v2.2.0...v2.2.1) (2026-12-03)


### Bug Fixes

* correções de bugs, principalmente no onlogin ([4037aff](https://github.com/marlon-bento/v-keycloak-store/commit/4037aff9842cd905d2acd29bd5ffd52583269018))

# [2.2.0](https://github.com/marlon-bento/v-keycloak-store/compare/v2.1.1...v2.2.0) (2026-11-12)


### Features

* adicionado parametro melhorado de loginRoute pra quando é necessário ir pra uma pagina especifica depois de logar, também foi melhorado o default para quando logar cair na rota que solicitou o login ([a9b81ae](https://github.com/marlon-bento/v-keycloak-store/commit/a9b81aeeeda2bda6dec4dbc14e0233b594b9a33a))

## [2.1.1](https://github.com/marlon-bento/v-keycloak-store/compare/v2.1.0...v2.1.1) (2026-11-11)


### Bug Fixes

* faltou o repositório e author ([ff2afa1](https://github.com/marlon-bento/v-keycloak-store/commit/ff2afa1169dcbcdb5b2f185b3ecef1266147d558))

# [2.1.0](https://github.com/marlon-bento/v-keycloak-store/compare/v1.5.1...v2.1.0) (2026-11-11)


### Bug Fixes

* travando o keycloak-js na versão 26.1.5 por que a 26.1.4 estáva com um bug na hora de logar que ficava dando tela branca ([6a99821](https://github.com/marlon-bento/v-keycloak-store/commit/6a99821743847af75715dc3d81d668048682e43d))


### Features

* inicando a versão 2 da biblioteca, melhorias nas diretivas, melhoria no guard, melhoria na tipagem, mudança de biblioteca core de keycloak-js para oidc-client-ts, também aumentaram as opções de customização inclusive adicionado modo de login por popup verifique as documentações para ver as melhorias ([e648db4](https://github.com/marlon-bento/v-keycloak-store/commit/e648db4a03e33ea50695a837ccb36e2fa8f791d4))

## [1.5.1](https://github.com/marlon-bento/v-keycloak-store/compare/v1.5.0...v1.5.1) (2026-09-28)


### Bug Fixes

* adicionando o jansem como contribuidor no npm da biblioteca ([beb0736](https://github.com/marlon-bento/v-keycloak-store/commit/beb0736dff3e75810e3ca7daf1dc1dbbd95488ea))

# [1.5.0](https://github.com/marlon-bento/v-keycloak-store/compare/v1.4.3...v1.5.0) (2026-09-28)


### Features

* adiciona composable usePermissions, suporte a RBAC em rotas e tipagem TypeScript ([e1eb814](https://github.com/marlon-bento/v-keycloak-store/commit/e1eb8144f9ed14bf735665daf39984888081805f))

## [1.4.3](https://github.com/marlon-bento/v-keycloak-store/compare/v1.4.2...v1.4.3) (2026-09-23)


### Bug Fixes

* resolução de bug que ocorria quando usava requireauth de ficar em loop infinito de redirecionamento ([5f98968](https://github.com/marlon-bento/v-keycloak-store/commit/5f98968dd8f1df022944e59150977481961b531e))

## [1.4.2](https://github.com/marlon-bento/v-keycloak-store/compare/v1.4.1...v1.4.2) (2026-09-22)


### Bug Fixes

* retirando logs e só deixando pra modo debug e modernizando o uso do router v4 ([7ef5ae6](https://github.com/marlon-bento/v-keycloak-store/commit/7ef5ae6eb94ffc5e31ac463838882863ab04b2cb))

## [1.4.1](https://github.com/marlon-bento/v-keycloak-store/compare/v1.4.0...v1.4.1) (2026-09-03)


### Bug Fixes

* analisando npm ci ([9ba94ce](https://github.com/marlon-bento/v-keycloak-store/commit/9ba94ce5ad9295af9779ba4ee56d64674a635239))
* arrumando versões ([be6b666](https://github.com/marlon-bento/v-keycloak-store/commit/be6b6661985d82c2ae3ccd885659b83e89c427ec))

# [1.4.0](https://github.com/marlon-bento/v-keycloak-store/compare/v1.3.0...v1.4.0) (2026-07-30)


### Features

* agora é possível rastrear logs de conexão que foi perdida ([c745c3e](https://github.com/marlon-bento/v-keycloak-store/commit/c745c3eef84ca376c5c886c8dcec7afcea5fce3f))

# [1.3.0](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.6...v1.3.0) (2026-07-16)


### Features

* disparando nova funcionalidade apos o merge ([0ffed6b](https://github.com/marlon-bento/v-keycloak-store/commit/0ffed6b885e32429e263830f3d0b983d5d56866c))
* testando feat para ver se vai gerar normalmente a release certa 2.x ([f84c621](https://github.com/marlon-bento/v-keycloak-store/commit/f84c62118fe7627c488d530eb628f2b131445c18))

## [1.2.6](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.5...v1.2.6) (2026-07-16)


### Bug Fixes

* o ultimo teste funcionou, barrou quando não tinha fix agora testando se passa com fix ([b21b701](https://github.com/marlon-bento/v-keycloak-store/commit/b21b7019800b7d0e0d64150663e1324df0b8ae85))

## [1.2.5](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.2...v1.2.5) (2026-07-16)

## [1.2.4](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.3...v1.2.4) (2026-07-16)

## [1.2.3](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.2...v1.2.3) (2026-07-16)

## [1.2.2](https://github.com/marlon-bento/v-keycloak-store/compare/v1.2.1...v1.2.2) (2026-07-16)


### Bug Fixes

* documentação adicionada ([002230f](https://github.com/marlon-bento/v-keycloak-store/commit/002230f46dbfb0cba45376e710aec5467a943cb6))
