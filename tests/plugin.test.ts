// ========
// Suite de testes unitarios para o KeycloakPlugin.
// Valida disparo de onLogin na inicializacao (redirect/sessao), login em rota publica
// via popup/onUserLoaded, nao duplicacao em refresh e integracao com o guard.
// ========

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import type { App } from 'vue';
import type { Router, RouteLocationNormalized } from 'vue-router';
import { KeycloakPlugin } from '../src/plugin';
import { useKeycloakStore } from '../src/store';
import type { KeycloakAdapter } from '../src/types';

function createMockApp(): App {
  return {
    directive() {
      return this;
    }
  } as unknown as App;
}

function createMockRouter() {
  let registeredGuard: ((to: RouteLocationNormalized) => Promise<unknown>) | null = null;
  const pushedRoutes: unknown[] = [];

  const router = {
    currentRoute: { value: { matched: [] } },
    beforeEach(guard: (to: RouteLocationNormalized) => Promise<unknown>) {
      registeredGuard = guard;
    },
    resolve(target: any) {
      const path = typeof target === 'string' ? target : (target?.path || '/');
      return { href: path, path, fullPath: path, matched: [] };
    },
    push(target: unknown) {
      pushedRoutes.push(target);
    }
  } as unknown as Router;

  return {
    router,
    pushedRoutes,
    getGuard: () => registeredGuard
  };
}

function createMockKeycloakAdapter(initialAuthenticated = false) {
  const adapter = {
    authenticated: initialAuthenticated,
    token: initialAuthenticated ? 'token-inicial' : null,
    idToken: null,
    refreshToken: null,
    tokenParsed: initialAuthenticated ? { sub: 'user-1', preferred_username: 'marlon' } : null,
    idTokenParsed: null,
    clientId: 'app-web',
    realm: 'meu-realm',
    url: 'https://auth.exemplo.com',
    loginMode: 'redirect',
    popupOverlayConfig: {},
    onAuthLogout: null,
    onAuthError: null,
    onAuthRefreshError: null,
    onTokenExpired: null,
    onUserLoaded: null,
    _storageListenerBound: false,
    _isLoggingOut: false,
    async init() {
      return this.authenticated;
    },
    async login() {},
    async loginPopup() {
      this.authenticated = true;
      this.token = 'token-popup';
      this.tokenParsed = { sub: 'user-1', preferred_username: 'marlon' };
      this.onUserLoaded?.({} as any);
      return {} as any;
    },
    async logout() {},
    async updateToken() {
      return false;
    }
  } as unknown as KeycloakAdapter;

  return adapter;
}

test('dispara onLogin quando init retorna autenticado (volta de redirect ou sessao ativa)', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(true);

  let onLoginCount = 0;
  let storeAutenticadaNoOnLogin = false;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  app.directive('can', {});
  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    onLogin: () => {
      onLoginCount++;
      storeAutenticadaNoOnLogin = useKeycloakStore().isAuthenticated;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;

  assert.equal(onLoginCount, 1);
  assert.equal(storeAutenticadaNoOnLogin, true);
});

test('em check-sso na rota publica, nao dispara onLogin no init e dispara 1x quando usuario loga via popup', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(false);

  let onLoginCount = 0;
  let storeAutenticadaNoOnLogin = false;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    optionsKeycloak: { onLoad: 'check-sso' },
    onLogin: () => {
      onLoginCount++;
      storeAutenticadaNoOnLogin = useKeycloakStore().isAuthenticated;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;

  const store = useKeycloakStore();
  assert.equal(onLoginCount, 0);
  assert.equal(store.isAuthenticated, false);

  await store.loginPopupAction();

  assert.equal(onLoginCount, 1);
  assert.equal(storeAutenticadaNoOnLogin, true);
  assert.equal(store.isAuthenticated, true);
});

test('nao dispara onLogin novamente na renovacao silenciosa de token via onUserLoaded', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(false);

  let onLoginCount = 0;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    optionsKeycloak: { onLoad: 'check-sso' },
    onLogin: () => {
      onLoginCount++;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;

  const store = useKeycloakStore();
  await store.loginPopupAction();
  assert.equal(onLoginCount, 1);

  // Simula renovacao silenciosa disparando onUserLoaded com token novo
  keycloak.token = 'token-renovado';
  keycloak.onUserLoaded?.({} as any);

  assert.equal(onLoginCount, 1);
  assert.equal(store.token, 'token-renovado');
});

test('volta a disparar onLogin se o usuario deslogar e logar novamente', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(true);

  let onLoginCount = 0;
  let onLogoutCount = 0;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    onLogin: () => {
      onLoginCount++;
    },
    onLogout: () => {
      onLogoutCount++;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;
  assert.equal(onLoginCount, 1);

  // Simula logout
  keycloak.authenticated = false;
  keycloak.token = null;
  keycloak.onAuthLogout?.();

  assert.equal(onLogoutCount, 1);
  assert.equal(useKeycloakStore().isAuthenticated, false);

  // Loga novamente via popup
  await useKeycloakStore().loginPopupAction();
  assert.equal(onLoginCount, 2);
});

test('nao duplica onLogin quando guard aciona login em popup com onUserLoaded conectado', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router, getGuard } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(false);

  keycloak.login = async () => {
    keycloak.authenticated = true;
    keycloak.token = 'token-via-guard-popup';
    keycloak.tokenParsed = { sub: 'user-1', groups: ['/ti'] };
    keycloak.onUserLoaded?.({} as any);
  };

  let onLoginCount = 0;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    optionsKeycloak: { onLoad: 'check-sso' },
    onLogin: () => {
      onLoginCount++;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;
  assert.equal(onLoginCount, 0);

  const guard = getGuard()!;
  const result = await guard({
    path: '/restrita',
    fullPath: '/restrita',
    matched: [{ meta: { requiresAuth: true, groups: ['TI'] } }]
  } as unknown as RouteLocationNormalized);

  assert.equal(result, true);
  assert.equal(onLoginCount, 1);
});

test('loginRoute como funcao redireciona dinamicamente apos login via popup em rota publica', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router, pushedRoutes } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(false);

  keycloak.loginPopup = async () => {
    keycloak.authenticated = true;
    keycloak.token = 'token-ti';
    keycloak.tokenParsed = { sub: 'user-1', groups: ['/ti'] };
    keycloak.onUserLoaded?.({} as any);
    return {} as any;
  };

  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    optionsKeycloak: { onLoad: 'check-sso' },
    loginRoute: ({ store }) => {
      if (store.hasGroup('TI')) return { name: 'painel-ti' };
      return { name: 'home' };
    },
    onReady: () => readyResolve()
  });

  await readyPromise;
  await useKeycloakStore().loginPopupAction();
  await new Promise((r) => setTimeout(r, 0));

  assert.deepEqual(pushedRoutes, [{ name: 'painel-ti' }]);
});

test('loginRoute como funcao redireciona no guard quando usuario loga via popup em rota protegida', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router, getGuard, pushedRoutes } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(false);

  keycloak.login = async () => {
    keycloak.authenticated = true;
    keycloak.token = 'token-coord';
    keycloak.tokenParsed = { sub: 'user-1', realm_access: { roles: ['COORDENADOR'] } };
    keycloak.onUserLoaded?.({} as any);
  };

  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    optionsKeycloak: { onLoad: 'check-sso' },
    loginRoute: ({ store }) => {
      if (store.hasRole('COORDENADOR')) return { name: 'coordenacao' };
      return null;
    },
    onReady: () => readyResolve()
  });

  await readyPromise;

  const guard = getGuard()!;
  const result = await guard({
    path: '/restrita',
    fullPath: '/restrita',
    matched: [{ meta: { requiresAuth: true } }]
  } as unknown as RouteLocationNormalized);

  assert.deepEqual(result, { name: 'coordenacao' });
  assert.deepEqual(pushedRoutes, []);
});

test('loginRoute como funcao NAO redireciona no init quando usuario ja estava logado (F5)', async () => {
  setActivePinia(createPinia());
  const app = createMockApp();
  const { router, getGuard, pushedRoutes } = createMockRouter();
  const keycloak = createMockKeycloakAdapter(true);

  let loginRouteChamado = false;
  let readyResolve!: () => void;
  const readyPromise = new Promise<void>((resolve) => {
    readyResolve = resolve;
  });

  KeycloakPlugin.install!(app, {
    keycloak,
    router,
    deactivateTimeout: true,
    loginRoute: () => {
      loginRouteChamado = true;
      return { name: 'painel-ti' };
    },
    onReady: () => readyResolve()
  });

  await readyPromise;

  const guard = getGuard()!;
  const result = await guard({
    path: '/pagina-atual',
    fullPath: '/pagina-atual',
    matched: [{ meta: { requiresAuth: true } }]
  } as unknown as RouteLocationNormalized);

  assert.equal(loginRouteChamado, false);
  assert.equal(result, true);
  assert.deepEqual(pushedRoutes, []);
});