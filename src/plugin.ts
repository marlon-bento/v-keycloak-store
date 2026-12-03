// ========
// Plugin principal do Vue 3 para inicializacao do adaptador OIDC/Keycloak,
// registro das diretivas v-can e v-has, controle do ciclo de renovacao de token,
// validacao inteligente de SSO ao focar na aba/janela e instalacao do guardiao de rotas.
// ========

import type { App, Plugin } from 'vue';
import { useKeycloakStore } from './store';
import directiveCan from './directiveCan';
import { createAuthGuard } from './guard';
import type { KeycloakPluginOptions } from './types';

export const KeycloakPlugin: Plugin<[KeycloakPluginOptions]> = {
  install: (app: App, options: KeycloakPluginOptions) => {
    app.directive('can', directiveCan);
    app.directive('has', directiveCan);

    if (!options?.keycloak) {
      throw new Error('A instância do Keycloak/OIDC deve ser fornecida!');
    }
    if (!options.router) {
      throw new Error('O roteador (router) deve ser fornecido!');
    }

    const {
      keycloak,
      router,
      onReady,
      onError,
      onLogout,
      onLogin,
      optionsKeycloak,
      refreshTimeout,
      deactivateTimeout,
      debug,
      loginRoute,
      forbiddenRoute,
      logoutRoute,
      onForbidden,
      rolesMode,
      groupsMode,
      customRules
    } = options;

    const keycloakStore = useKeycloakStore();

    if (debug) {
      keycloakStore.setModoDebug(true);
      console.info('[v-keycloak-store] Modo debug ativado.');
    }

    // Resolve o objeto loginRoute do Vue Router para a URL completa de retorno pos-login (modo estatico)
    if (loginRoute && typeof loginRoute !== 'function' && typeof window !== 'undefined') {
      const rotaLoginResolvida = router.resolve(loginRoute);
      keycloak._defaultLoginRedirectUri = new URL(rotaLoginResolvida.href, window.location.origin).href;
    }
    

    // Resolve o objeto logoutRoute do Vue Router para a URL completa exigida no pos-logout
    if (logoutRoute && typeof window !== 'undefined') {
      const rotaLogoutResolvida = router.resolve(logoutRoute);
      keycloak._defaultPostLogoutRedirectUri = new URL(rotaLogoutResolvida.href, window.location.origin).href;
    }

    keycloakStore.setKeycloakInstance(keycloak);

    let refreshIntervalId: ReturnType<typeof setInterval> | null = null;
    let lastFocusCheckTimestamp = Date.now();
    let visibilityListenerBound = false;
    let isCheckingSession = false;

    const stopTokenRefresh = () => {
      if (refreshIntervalId !== null) {
        clearInterval(refreshIntervalId);
        refreshIntervalId = null;
      }
    };

    const loginRouteFn = typeof loginRoute === 'function' ? loginRoute : null;

    // Detecta antes do init() se a URL atual e retorno de callback OAuth2 (evita rodar no F5)
    const veioDeCallbackOAuth = typeof window !== 'undefined' && (() => {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      return (
        (searchParams.has('code') && searchParams.has('state')) ||
        (hashParams.has('code') && hashParams.has('state'))
      );
    })();

    let guardEmExecucao = false;
    let loginDinamicoPendente = Boolean(loginRouteFn && veioDeCallbackOAuth);

    const executarLoginRouteDinamico = async () => {
      if (!loginRouteFn || !keycloakStore.isAuthenticated) return;
      if (typeof router.isReady === 'function') {
        await router.isReady();
      }
      if (!keycloakStore.isAuthenticated) return;
      const destino = await loginRouteFn({
        store: keycloakStore,
        to: router.currentRoute.value
      });
      if (destino) {
        await router.push(destino);
      }
    };

    // Sincroniza a store e dispara onLogin apenas na transicao de deslogado para logado
    const syncAndNotifyLogin = (acionarLoginRoute = false) => {
      const estavaAutenticado = keycloakStore.isAuthenticated;
      keycloakStore.getDataKeycloak();
      if (!estavaAutenticado && keycloakStore.isAuthenticated) {
        onLogin?.();

        if (acionarLoginRoute && loginRouteFn) {
          if (guardEmExecucao) {
            loginDinamicoPendente = true;
          } else {
            void executarLoginRouteDinamico();
          }
        }
      }
    };

    // Redireciona para logoutRoute (se definida) ou aciona login caso a sessao caia em uma rota protegida
    const handleSessionLostOnProtectedRoute = () => {
      if (logoutRoute) {
        router.push(logoutRoute);
        return;
      }

      const currentRoute = router.currentRoute?.value;
      const requiresAuth = currentRoute?.matched?.some(
        (record) => record.meta?.requiresAuth || record.meta?.roles || record.meta?.groups
      );

      if (requiresAuth) {
        const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
        const baseHref = currentRoute ? router.resolve(currentRoute).href : window.location.pathname;
        const redirectUri = origin ? `${origin}${baseHref}` : undefined;
        keycloak.login({ redirectUri });
      }
    };

    keycloak.onUserLoaded = () => {
      syncAndNotifyLogin();
    };

    // Sincroniza ou encerra a sessao quando o token e verificado no servidor
    const refreshAndSync = async (forceServerCheck = false) => {
      if (!keycloak.authenticated || keycloak._isLoggingOut || isCheckingSession) return;
      isCheckingSession = true;

      try {
        const minValidity = forceServerCheck ? -1 : 70;
        const refreshed = await keycloak.updateToken(minValidity);
        lastFocusCheckTimestamp = Date.now();
        if (refreshed) {
          if (debug) {
            console.info('[v-keycloak-store] Token renovado e sincronizado com sucesso.');
          }
          keycloakStore.getDataKeycloak();
        }
      } catch {
        if (!keycloak.authenticated) {
          stopTokenRefresh();
          keycloakStore.registrarLogDeslogamento(
            'Sessão encerrada remotamente no servidor SSO ou token expirado sem renovação.',
            true
          );
          keycloakStore.removeDataKeycloak();
          onLogout?.();
          handleSessionLostOnProtectedRoute();
          return;
        }
        keycloakStore.registrarLogDeslogamento('Oscilação de rede no refreshAndSync, mantendo sessão local ativa.', false);
      } finally {
        isCheckingSession = false;
      }
    };

    // Revalida silenciosamente a sessao SSO quando o usuario alterna de aba ou clica de volta na janela
    const setupVisibilitySessionCheck = () => {
      if (typeof document === 'undefined' || visibilityListenerBound) return;
      visibilityListenerBound = true;

      const checkOnReturn = () => {
        if (document.visibilityState !== 'visible' || !keycloak.authenticated || keycloak._isLoggingOut) return;

        const elapsedMs = Date.now() - lastFocusCheckTimestamp;
        if (elapsedMs > 2000) {
          lastFocusCheckTimestamp = Date.now();
          refreshAndSync(true);
        }
      };

      document.addEventListener('visibilitychange', checkOnReturn);
      if (typeof window !== 'undefined') {
        window.addEventListener('focus', checkOnReturn);
      }
    };

    const startTokenRefresh = () => {
      stopTokenRefresh();
      refreshIntervalId = setInterval(() => {
        refreshAndSync(false);
      }, refreshTimeout || 90000);
    };

    const initPromise = keycloak.init({
      ...optionsKeycloak
    }).then((authenticated) => {
      if (authenticated) {
        syncAndNotifyLogin();
      } else {
        loginDinamicoPendente = false;
        keycloakStore.getDataKeycloak();
      }
      // A partir daqui, qualquer novo login (ex: popup) tambem aciona loginRoute dinamico
      keycloak.onUserLoaded = () => {
        syncAndNotifyLogin(true);
      };
      onReady?.();
      // Fallback caso o router ja tenha finalizado a navegacao inicial antes do init terminar
      if (authenticated && loginDinamicoPendente && !guardEmExecucao) {
        void (async () => {
          if (typeof router.isReady === 'function') {
            await router.isReady();
          }
          if (!loginDinamicoPendente || !keycloakStore.isAuthenticated) return;
          loginDinamicoPendente = false;
          await executarLoginRouteDinamico();
        })();
      }
      keycloak.onAuthLogout = () => {
        stopTokenRefresh();
        keycloakStore.registrarLogDeslogamento('Sessão encerrada (onAuthLogout / outra aba ou SSO).');
        keycloakStore.removeDataKeycloak();
        onLogout?.();
        handleSessionLostOnProtectedRoute();
      };

      keycloak.onAuthError = (errorData) => {
        const erroMsg = errorData ? JSON.stringify(errorData) : 'Erro desconhecido';
        keycloakStore.registrarLogDeslogamento(`Evento onAuthError disparado: ${erroMsg}`, false);
      };

      keycloak.onAuthRefreshError = () => {
        keycloakStore.registrarLogDeslogamento('Falha na renovação silenciosa do token em background.', false);
      };

      keycloak.onTokenExpired = () => {
        keycloakStore.registrarLogDeslogamento('Token expirado, acionando refreshAndSync.', false);
        refreshAndSync(false);
      };

      if (deactivateTimeout !== true) {
        startTokenRefresh();
        setupVisibilitySessionCheck();
      }
    }).catch((error: any) => {
      loginDinamicoPendente = false;
      keycloak.onUserLoaded = () => {
        syncAndNotifyLogin(true);
      };
      keycloakStore.registrarLogDeslogamento(`Erro no init da autenticação: ${error?.message || error}`, false);
      if (onError) {
        onError(error);
      } else {
        console.error('[v-keycloak-store] Falha ao inicializar autenticação:', error);
      }
      onReady?.();
    });

    const authGuard = createAuthGuard({
      router,
      keycloak,
      store: keycloakStore,
      initPromise,
      forbiddenRoute,
      onForbidden,
      onLogin,
      rolesMode,
      groupsMode,
      customRules,
      debug
    });

    router.beforeEach(async (to) => {
      if (loginDinamicoPendente) {
        await initPromise;
        if (loginDinamicoPendente && loginRouteFn && keycloakStore.isAuthenticated) {
          loginDinamicoPendente = false;
          const destino = await loginRouteFn({ store: keycloakStore, to });
          if (destino) {
            return destino;
          }
        }
      }

      guardEmExecucao = true;
      try {
        const resultado = await authGuard(to);

        if (loginDinamicoPendente && loginRouteFn && keycloakStore.isAuthenticated) {
          loginDinamicoPendente = false;
          const destino = await loginRouteFn({ store: keycloakStore, to });
          if (destino) {
            return destino;
          }
        }

        return resultado;
      } finally {
        guardEmExecucao = false;
      }
    });
  }
};