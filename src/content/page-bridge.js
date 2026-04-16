/**
 * page-bridge.js — runs in the page's MAIN JavaScript world.
 *
 * Primary strategy: intercept Zillow's GraphQL fetches. Every listing
 * navigation triggers GraphQL requests whose responses contain
 * { data.property.zpid, .latitude, .longitude }.  We cache coords keyed by
 * zpid so that buildDetail() always looks up the CURRENT URL's zpid — making
 * staleness structurally impossible regardless of prefetch order or timing.
 *
 * Secondary strategy: intercept /_next/data/ fetches (Pages Router legacy).
 * Kept as a fallback in case Zillow ever reverts or uses it for some routes.
 *
 * Tertiary: respond to explicit pull requests (__ze_pull__) by returning the
 * current buildDetail() snapshot — used by the initial full-page load path
 * and by the content script's retry loop.
 *
 * Event protocol:
 *   content → bridge : '__ze_pull__'    (one-shot data request)
 *   bridge → content : '__ze_data__'    (response to pull)
 *   bridge → content : '__ze_route__'   (push — new listing data is ready)
 */
(function () {
  const EV_PULL  = '__ze_pull__';
  const EV_DATA  = '__ze_data__';
  const EV_ROUTE = '__ze_route__';

  // Primary cache: zpid (string) → { zpid, lat, lng }
  // Populated from GraphQL responses. Keyed by zpid so buildDetail() can
  // always find the correct listing regardless of which was fetched most recently.
  const coordsCache = {};

  // Legacy cache: pageProps from /_next/data/ (Pages Router).
  // Populated only if that path is active; null otherwise.
  let latestPageProps = null;

  // ── Fetch intercept ─────────────────────────────────────────────────────────
  const _origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const response = await _origFetch(input, init);
    try {
      const url = (
        typeof input === 'string'  ? input :
        input instanceof URL      ? input.href :
        input instanceof Request  ? input.url : ''
      );

      // Primary: Zillow GraphQL — fires on every SPA listing navigation.
      // Response shape: { data: { property: { zpid, latitude, longitude, … } } }
      if (url.includes('/graphql')) {
        response.clone().json().then((json) => {
          const prop = json?.data?.property;
          if (prop?.latitude != null && prop?.longitude != null && prop?.zpid != null) {
            coordsCache[String(prop.zpid)] = {
              zpid: String(prop.zpid),
              lat:  prop.latitude,
              lng:  prop.longitude,
            };
            push();
          }
        }).catch(() => {});
      }

      // Secondary: /_next/data/ — legacy Pages Router path, kept as fallback.
      if (url.includes('/_next/data/') && url.includes('/homedetails/')) {
        response.clone().json().then((json) => {
          const pp = json?.pageProps;
          if (pp?.componentProps != null) {
            latestPageProps = pp;
            push();
          }
        }).catch(() => {});
      }
    } catch (_) {}
    return response;
  };

  // ── Coord lookup for the current URL ────────────────────────────────────────
  function getCoordsForCurrentUrl() {
    const m = window.location.pathname.match(/\/(\d+)_zpid/);
    return m ? (coordsCache[m[1]] ?? null) : null;
  }

  // ── Legacy: router.components (Pages Router fallback) ───────────────────────
  function getRouterPageProps() {
    try {
      const router = window.next?.router;
      if (!router?.components) return null;
      const direct = router.components[router.pathname]?.props?.pageProps;
      if (direct?.componentProps != null) return direct;
      for (const key of Object.keys(router.components)) {
        if (key === '__APP__' || key.startsWith('/_')) continue;
        const pp = router.components[key]?.props?.pageProps;
        if (pp?.componentProps != null) return pp;
      }
    } catch (_) {}
    return null;
  }

  function buildDetail() {
    return {
      coords:    getCoordsForCurrentUrl(),
      pageProps: latestPageProps ?? getRouterPageProps(),
      nextData:  window.__NEXT_DATA__,
    };
  }

  function push() {
    window.dispatchEvent(new CustomEvent(EV_ROUTE, { detail: buildDetail() }));
  }

  // ── Pull requests from isolated content script ───────────────────────────────
  window.addEventListener(EV_PULL, () => {
    window.dispatchEvent(new CustomEvent(EV_DATA, { detail: buildDetail() }));
  });

  // ── Router event hooks (best-effort, may be unavailable) ────────────────────
  // If router.events exists (Pages Router), hook routeChangeComplete as an
  // additional push trigger. Not required — the GraphQL intercept is the
  // primary push source and the content script's pull/retry loop is the safety net.
  function hookRouter() {
    const events = window.next?.router?.events;
    if (!events?.on) return false;
    events.on('routeChangeComplete', push);
    return true;
  }

  if (!hookRouter()) {
    const iv = setInterval(() => { if (hookRouter()) clearInterval(iv); }, 200);
    setTimeout(() => clearInterval(iv), 15_000);
  }
})();
