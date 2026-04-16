const ZPID_URL_RE = /\/homedetails\/([^/]+)\/(\d+)_zpid/;

const EV_PULL = '__ze_pull__';
const EV_DATA = '__ze_data__';

export class ZillowPageParser {
  isDetailPage() {
    return ZPID_URL_RE.test(window.location.pathname);
  }

  getZpidFromUrl() {
    const m = window.location.pathname.match(ZPID_URL_RE);
    return m ? m[2] : null;
  }

  getAddressFromUrl() {
    const m = window.location.pathname.match(ZPID_URL_RE);
    return m ? m[1].replace(/-/g, ' ') : null;
  }

  /**
   * Pulls data from the bridge and extracts { zpid, address, lat, lng },
   * trying sources in priority order:
   *
   *   1. coords  — GraphQL cache keyed by zpid (primary for SPA navigations)
   *   2. pageProps from /_next/data/ or router.components  (Pages Router legacy)
   *   3. window.__NEXT_DATA__ via bridge                    (reliable on first full load)
   *   4. DOM #__NEXT_DATA__                                 (last resort)
   *
   * @returns {Promise<{ zpid, address, lat, lng } | null>}
   */
  async parse() {
    const bridge = await this._pullFromBridge();
    return (
      this._extractFromCoords(bridge?.coords)                                ??
      this._extractFromPageProps(bridge?.pageProps)                          ??
      this._extractFromPageProps(bridge?.nextData?.props?.pageProps)         ??
      this._extractFromPageProps(this._readNextDataDom()?.props?.pageProps)  ??
      null
    );
  }

  /**
   * Synchronous extraction from an already-received bridge detail payload.
   * Used by the navigation handler when the bridge pushed data via __ze_route__.
   */
  extractFromBridgeDetail(detail) {
    if (!detail) return null;
    return (
      this._extractFromCoords(detail.coords)                        ??
      this._extractFromPageProps(detail.pageProps)                  ??
      this._extractFromPageProps(detail.nextData?.props?.pageProps) ??
      null
    );
  }

  // ── private ──────────────────────────────────────────────────────────────

  _pullFromBridge() {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(null), 500);
      window.addEventListener(EV_DATA, (e) => {
        clearTimeout(timeout);
        resolve(e.detail ?? null);
      }, { once: true });
      window.dispatchEvent(new Event(EV_PULL));
    });
  }

  _readNextDataDom() {
    const el = document.getElementById('__NEXT_DATA__');
    if (!el) return null;
    try { return JSON.parse(el.textContent); } catch { return null; }
  }

  /**
   * Extracts { zpid, address, lat, lng } from a coords object produced by
   * the GraphQL intercept. Validates that the zpid matches the current URL.
   */
  _extractFromCoords(coords) {
    if (!coords?.lat || !coords?.lng) return null;
    try {
      const urlZpid    = (this.getZpidFromUrl() ?? '').replace(/\D/g, '');
      const coordsZpid = String(coords.zpid ?? '').replace(/\D/g, '');
      if (urlZpid && coordsZpid && urlZpid !== coordsZpid) return null;
      const lat = parseFloat(coords.lat);
      const lng = parseFloat(coords.lng);
      if (!isFinite(lat) || !isFinite(lng)) return null;
      return {
        zpid:    urlZpid || coordsZpid,
        address: this.getAddressFromUrl(),
        lat,
        lng,
      };
    } catch {
      return null;
    }
  }

  /**
   * Extracts { zpid, address, lat, lng } from a pageProps object.
   * Legacy path for initial full-page load or Pages Router /_next/data/ fetches.
   */
  _extractFromPageProps(pageProps) {
    if (!pageProps) return null;
    try {
      const cp = pageProps?.componentProps;
      if (!cp) return null;

      const latLng = (
        this._tryLatLng(cp?.searchPageStateParams?.query?.latitude, cp?.searchPageStateParams?.query?.longitude) ??
        this._tryLatLng(cp?.hdpData?.homeInfo?.latitude,            cp?.hdpData?.homeInfo?.longitude)            ??
        this._tryLatLng(cp?.listing?.latitude,                      cp?.listing?.longitude)                      ??
        this._tryLatLng(cp?.property?.latitude,                     cp?.property?.longitude)                     ??
        this._tryLatLng(pageProps?.hdpData?.homeInfo?.latitude,     pageProps?.hdpData?.homeInfo?.longitude)     ??
        null
      );

      if (!latLng) return null;

      const propsZpid = String(cp?.zpid ?? cp?.searchPageStateParams?.zpid ?? cp?.hdpData?.homeInfo?.zpid ?? '').replace(/\D/g, '');
      const urlZpid   = (this.getZpidFromUrl() ?? '').replace(/\D/g, '');

      if (urlZpid && propsZpid && urlZpid !== propsZpid) {
        console.warn(`[ZillowEnricher] Stale pageProps (zpid ${propsZpid} ≠ URL ${urlZpid})`);
        return null;
      }

      return {
        zpid:    urlZpid || propsZpid,
        address: this.getAddressFromUrl(),
        lat:     latLng.lat,
        lng:     latLng.lng,
      };
    } catch {
      return null;
    }
  }

  _tryLatLng(lat, lng) {
    if (lat == null || lng == null) return null;
    const latN = parseFloat(lat);
    const lngN = parseFloat(lng);
    if (!isFinite(latN) || !isFinite(lngN)) return null;
    return { lat: latN, lng: lngN };
  }
}
