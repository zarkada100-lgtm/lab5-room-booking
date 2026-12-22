// Универсальный движок учебного API. В этом файле маршруты и сами данные не описываются.
// Приложение продолжает делать обычные fetch-запросы, но адреса /api/* обрабатываются здесь.
(function () {
  const originalFetch = window.fetch.bind(window);
  let delayMin = 300;
  let delayMax = 800;
  let errorRate = 0;
  let networkDown = false;

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function makeResponse(data, status) {
    const payload = JSON.stringify(data);
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : status === 201 ? 'Created' : 'Error',
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => JSON.parse(payload),
      text: async () => payload
    };
  }

  function matchRoute(method, pathname) {
    for (const [pattern, handler] of Object.entries(ROUTES)) {
      const [routeMethod, routePath] = pattern.split(' ');
      if (routeMethod !== method) continue;
      const names = [];
      const regexText = routePath.replace(/:[^/]+/g, (part) => {
        names.push(part.slice(1));
        return '([^/]+)';
      });
      const match = pathname.match(new RegExp(`^${regexText}$`));
      if (match) {
        const params = {};
        names.forEach((name, index) => { params[name] = decodeURIComponent(match[index + 1]); });
        return { handler, params };
      }
    }
    return null;
  }

  window.fetch = async function (input, options = {}) {
    const rawUrl = typeof input === 'string' ? input : input.url;
    let url;
    try {
      url = new URL(rawUrl, window.location.href);
    } catch (_error) {
      return originalFetch(input, options);
    }

    if (!url.pathname.startsWith('/api/')) return originalFetch(input, options);
    if (networkDown) throw new TypeError('Сетевая ошибка: нет соединения с учебным сервером.');

    const delay = delayMin + Math.random() * Math.max(0, delayMax - delayMin);
    await wait(delay);
    if (Math.random() < errorRate) {
      return makeResponse({ message: 'Учебный сервер временно недоступен.' }, 500);
    }

    const method = String(options.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    const route = matchRoute(method, url.pathname);
    if (!route) return makeResponse({ message: `Для запроса ${method} ${url.pathname} нет обработчика в ROUTES.` }, 404);

    let body = {};
    if (options.body) {
      try { body = JSON.parse(options.body); }
      catch (_error) { return makeResponse({ message: 'Тело запроса должно быть в формате JSON.' }, 400); }
    }

    const query = Object.fromEntries(url.searchParams.entries());
    try {
      const data = await route.handler({ query, body, params: route.params, method, url });
      return makeResponse(data, method === 'POST' ? 201 : 200);
    } catch (error) {
      if (error instanceof MockApiError) return makeResponse({ message: error.message }, error.status);
      return makeResponse({ message: 'Внутренняя ошибка учебного API.' }, 500);
    }
  };

  window.MockApi = {
    setDelay(min, max) {
      delayMin = Math.max(0, Number(min) || 0);
      delayMax = Math.max(delayMin, Number(max) || delayMin);
    },
    setErrorRate(rate) {
      errorRate = Math.min(1, Math.max(0, Number(rate) || 0));
    },
    setNetworkDown(value) {
      networkDown = Boolean(value);
    },
    reset() {
      delayMin = 300;
      delayMax = 800;
      errorRate = 0;
      networkDown = false;
    }
  };
})();
