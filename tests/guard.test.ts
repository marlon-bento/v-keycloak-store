// ========
// Suite de testes unitarios para o guardiao de rotas (createAuthGuard).
// Valida redirecionamento para login, bloqueio 403, auto-recuperacao e customRules.
// ========

import test from 'node:test';
import assert from 'node:assert/strict';
import type { RouteLocationNormalized, Router } from 'vue-router';
import { createAuthGuard } from '../src/guard';
import type { KeycloakLoginOptions } from '../src/types';

function createMockKeycloak(authenticated = false) {
  return {
    authenticated,
    loginCalled: false,
    loginRedirectUri: '',
    async login(options?: KeycloakLoginOptions) {
      this.loginCalled = true;
      this.loginRedirectUri = options?.redirectUri ?? '';
    }
  };
}

interface MockStoreOptions {
  token?: string;
  roles?: string[];
  groups?: string[];
}

function createMockStore({ token = '', roles = [], groups = [] }: MockStoreOptions = {}) {
  return {
    token,
    roles,
    groups,
    logs: [] as string[],
    registrarLogDeslogamento(msg: string) {
      this.logs.push(msg);
    },
    getDataKeycloak() {
      return true;
    },
    removeDataKeycloak() {}
  };
}

test('permite navegacao quando rota nao possui regras de autenticacao', async () => {
  const guard = createAuthGuard({
    store: createMockStore(),
    keycloak: createMockKeycloak(false)
  });

  const to = {
    matched: [{ meta: {} }],
    path: '/public',
    fullPath: '/public'
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, true);
});

test('redireciona para login do Keycloak quando rota exige autenticacao e usuario nao autenticado', async () => {
  const keycloak = createMockKeycloak(false);
  const store = createMockStore();
  const guard = createAuthGuard({
    store,
    keycloak,
    initPromise: Promise.resolve()
  });

  const to = {
    matched: [{ meta: { requiresAuth: true } }],
    path: '/dashboard',
    fullPath: '/dashboard?tab=1'
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, false);
  assert.equal(keycloak.loginCalled, true);
  assert.match(keycloak.loginRedirectUri, /\/dashboard\?tab=1/);
});

test('redireciona para forbiddenRoute quando usuario autenticado nao possui role exigida', async () => {
  const keycloak = createMockKeycloak(true);
  const store = createMockStore({
    token: 'mock-token',
    roles: ['INVENTARIO_VIEW_EQUIPAMENTO']
  });
  let onForbiddenCalledWith: RouteLocationNormalized | null = null;

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    onForbidden: (route) => {
      onForbiddenCalledWith = route;
    }
  });

  const to = {
    name: 'criar-equipamento',
    path: '/gerenciar/equipamentos/criar',
    fullPath: '/gerenciar/equipamentos/criar',
    matched: [
      { meta: { requiresAuth: true } },
      { meta: { roles: ['INVENTARIO_MANAGE_EQUIPAMENTO'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.deepEqual(result, {
    name: 'error-403',
    query: { redirect: '/gerenciar/equipamentos/criar' }
  });
  assert.equal(onForbiddenCalledWith, to);
});

test('libera rota quando usuario possui role requerida', async () => {
  const keycloak = createMockKeycloak(true);
  const store = createMockStore({
    token: 'mock-token',
    roles: ['INVENTARIO_MANAGE_EQUIPAMENTO']
  });

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    name: 'criar-equipamento',
    path: '/gerenciar/equipamentos/criar',
    fullPath: '/gerenciar/equipamentos/criar',
    matched: [
      { meta: { roles: ['INVENTARIO_MANAGE_EQUIPAMENTO'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, true);
});

test('recupera automaticamente do 403 quando usuario ja tem permissao para a rota de destino', async () => {
  const keycloak = createMockKeycloak(true);
  const store = createMockStore({
    token: 'mock-token',
    roles: ['INVENTARIO_VIEW_AUDITORIA']
  });

  const mockRouter = {
    resolve(path: string) {
      if (path === '/gerenciar/auditorias') {
        return {
          path,
          fullPath: path,
          matched: [
            { meta: { roles: ['INVENTARIO_VIEW_AUDITORIA'] } }
          ]
        };
      }
      return { path, fullPath: path, matched: [] };
    }
  } as unknown as Router;

  const guard = createAuthGuard({
    router: mockRouter,
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    name: 'error-403',
    path: '/403',
    fullPath: '/403?redirect=/gerenciar/auditorias',
    query: { redirect: '/gerenciar/auditorias' },
    matched: [{ meta: {} }]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.deepEqual(result, { path: '/gerenciar/auditorias' });
});

test('executa customRules adequadamente para integracao com feature flags ou regras externas', async () => {
  const keycloak = createMockKeycloak(true);
  const store = createMockStore({ token: 'mock-token' });

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    customRules: async (record) => {
      if (record.meta?.featureFlag === 'NOVO_FLUXO') {
        return false;
      }
      return true;
    }
  });

  const to = {
    path: '/recurso-beta',
    fullPath: '/recurso-beta',
    matched: [
      { meta: { featureFlag: 'NOVO_FLUXO' } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.deepEqual(result, {
    name: 'error-403',
    query: { redirect: '/recurso-beta' }
  });
});

test('quando nao autenticado em rota com requiresAuth e groups, manda para login do Keycloak e NAO para forbiddenRoute', async () => {
  const keycloak = createMockKeycloak(false);
  const store = createMockStore({ token: '', groups: [] });
  let onForbiddenCalled = false;
  let onLoginCalled = false;

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    onForbidden: () => {
      onForbiddenCalled = true;
    },
    onLogin: () => {
      onLoginCalled = true;
    }
  });

  const to = {
    path: '/admin/usuarios',
    fullPath: '/admin/usuarios',
    matched: [
      { meta: { requiresAuth: true, groups: ['TI'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, false);
  assert.equal(keycloak.loginCalled, true);
  assert.equal(onForbiddenCalled, false);
  assert.equal(onLoginCalled, false);
});

test('quando nao autenticado em rota apenas com groups (sem requiresAuth explicito), manda para login e NAO para forbiddenRoute', async () => {
  const keycloak = createMockKeycloak(false);
  const store = createMockStore({ token: '', groups: [] });
  let onForbiddenCalled = false;

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    onForbidden: () => {
      onForbiddenCalled = true;
    }
  });

  const to = {
    path: '/setor-ti',
    fullPath: '/setor-ti',
    matched: [
      { meta: { groups: ['TI'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, false);
  assert.equal(keycloak.loginCalled, true);
  assert.equal(onForbiddenCalled, false);
});

test('em login sincrono (popup), primeiro autentica e so depois valida grupo liberando acesso', async () => {
  const store = createMockStore({ token: '', groups: [] });
  let onLoginCalled = false;

  const keycloak = {
    authenticated: false,
    loginCalled: false,
    async login() {
      this.loginCalled = true;
      this.authenticated = true;
    }
  };

  store.getDataKeycloak = () => {
    store.token = 'novo-token';
    store.groups = ['/departamentos/ti/'];
    return true;
  };

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    onLogin: () => {
      onLoginCalled = true;
    }
  });

  const to = {
    path: '/painel-ti',
    fullPath: '/painel-ti',
    matched: [
      { meta: { requiresAuth: true, groups: ['TI'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(keycloak.loginCalled, true);
  assert.equal(onLoginCalled, true);
  assert.equal(result, true);
});

test('em login sincrono (popup), redireciona para forbiddenRoute se apos logar o usuario nao tiver o grupo exigido', async () => {
  const store = createMockStore({ token: '', groups: [] });
  let onForbiddenCalled = false;

  const keycloak = {
    authenticated: false,
    loginCalled: false,
    async login() {
      this.loginCalled = true;
      this.authenticated = true;
    }
  };

  store.getDataKeycloak = () => {
    store.token = 'novo-token';
    store.groups = ['/departamentos/rh'];
    return true;
  };

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' },
    onForbidden: () => {
      onForbiddenCalled = true;
    }
  });

  const to = {
    path: '/painel-ti',
    fullPath: '/painel-ti',
    matched: [
      { meta: { requiresAuth: true, groups: ['TI'] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(keycloak.loginCalled, true);
  assert.equal(onForbiddenCalled, true);
  assert.deepEqual(result, {
    name: 'error-403',
    query: { redirect: '/painel-ti' }
  });
});

test('valida groupsMode all e normalizacao de caminho hierarquico para usuario autenticado', async () => {
  const keycloak = createMockKeycloak(true);
  const store = createMockStore({
    token: 'mock-token',
    groups: ['/org/ti/', 'FINANCEIRO']
  });

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const rotaPermitida = {
    path: '/relatorios',
    fullPath: '/relatorios',
    matched: [
      { meta: { requiresAuth: true, groups: ['TI', 'financeiro'], groupsMode: 'all' } }
    ]
  } as unknown as RouteLocationNormalized;

  const rotaNegada = {
    path: '/auditoria',
    fullPath: '/auditoria',
    matched: [
      { meta: { requiresAuth: true, groups: ['TI', 'AUDITORIA'], groupsMode: 'all' } }
    ]
  } as unknown as RouteLocationNormalized;

  assert.equal(await guard(rotaPermitida), true);
  assert.deepEqual(await guard(rotaNegada), {
    name: 'error-403',
    query: { redirect: '/auditoria' }
  });
});

test('nao exige autenticacao quando meta.groups ou meta.roles forem arrays vazios sem requiresAuth', async () => {
  const keycloak = createMockKeycloak(false);
  const store = createMockStore();

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    path: '/aberta',
    fullPath: '/aberta',
    matched: [
      { meta: { groups: [], roles: [] } }
    ]
  } as unknown as RouteLocationNormalized;

  const result = await guard(to);

  assert.equal(result, true);
  assert.equal(keycloak.loginCalled, false);
});

test('libera rota protegida por roles e groups quando usuario for is_superuser', async () => {
  const keycloak = createMockKeycloak(true);
  const store = {
    ...createMockStore({ token: 'mock-token', roles: [], groups: [] }),
    is_superuser: true
  };

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    path: '/super-restrito',
    fullPath: '/super-restrito',
    matched: [
      { meta: { requiresAuth: true, roles: ['ADMIN'], groups: ['TI'] } }
    ]
  } as unknown as RouteLocationNormalized;

  assert.equal(await guard(to), true);
});

test('nao auto-recupera da forbiddenRoute quando usuario nao esta autenticado e rota destino exige auth', async () => {
  const keycloak = createMockKeycloak(false);
  const store = createMockStore({ token: '', groups: [] });

  const mockRouter = {
    resolve(path: string) {
      return {
        path,
        fullPath: path,
        href: path,
        matched: [{ meta: { requiresAuth: true } }]
      };
    }
  } as unknown as Router;

  const guard = createAuthGuard({
    router: mockRouter,
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    name: 'error-403',
    path: '/403',
    fullPath: '/403?redirect=/dashboard',
    query: { redirect: '/dashboard' },
    matched: [{ meta: {} }]
  } as unknown as RouteLocationNormalized;

  assert.equal(await guard(to), true);
});

test('bloqueia navegacao imediatamente sem chamar login quando logout esta em andamento', async () => {
  const keycloak = {
    ...createMockKeycloak(false),
    _isLoggingOut: true
  };
  const store = createMockStore();

  const guard = createAuthGuard({
    store,
    keycloak,
    forbiddenRoute: { name: 'error-403' }
  });

  const to = {
    path: '/dashboard',
    fullPath: '/dashboard',
    matched: [{ meta: { requiresAuth: true, groups: ['TI'] } }]
  } as unknown as RouteLocationNormalized;

  assert.equal(await guard(to), false);
  assert.equal(keycloak.loginCalled, false);
});