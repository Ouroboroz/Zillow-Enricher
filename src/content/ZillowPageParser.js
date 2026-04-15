const ZPID_URL_RE = /\/homedetails\/([^/]+)\/(\d+)_zpid/;

export class ZillowPageParser {
  /**
   * Returns true if the current page is a Zillow listing detail page.
   */
  isDetailPage() {
    return ZPID_URL_RE.test(window.location.pathname);
  }

  /**
   * Extracts the ZPID from the URL path.
   * @returns {string|null}
   */
  getZpidFromUrl() {
    const match = window.location.pathname.match(ZPID_URL_RE);
    return match ? match[2] : null;
  }

  /**
   * Derives a human-readable address from the URL slug.
   * e.g. "56-School-St-Somerville-MA-02143" → "56 School St, Somerville, MA 02143"
   * Used as fallback since address fields aren't in __NEXT_DATA__.
   * @returns {string|null}
   */
  getAddressFromUrl() {
    const match = window.location.pathname.match(ZPID_URL_RE);
    if (!match) return null;
    return match[1].replace(/-/g, ' ');
  }

  /**
   * Parses listing data from window.__NEXT_DATA__.
   *
   * Confirmed structure (as of April 2026):
   *   pageProps.componentProps.zpid
   *   pageProps.componentProps.searchPageStateParams.query.latitude
   *   pageProps.componentProps.searchPageStateParams.query.longitude
   *
   * @returns {{ zpid, address, lat, lng } | null}
   */
  parse() {
    // Content scripts run in an isolated JS world and cannot access window.__NEXT_DATA__
    // set by page scripts. Reading the raw <script> DOM element works because the DOM
    // is shared between the page and content scripts.
    const scriptEl = document.getElementById('__NEXT_DATA__');
    if (!scriptEl) {
      console.warn('[ZillowEnricher] __NEXT_DATA__ script tag not found');
      return null;
    }
    let nextData;
    try {
      nextData = JSON.parse(scriptEl.textContent);
    } catch (err) {
      console.warn('[ZillowEnricher] Failed to parse __NEXT_DATA__:', err);
      return null;
    }

    try {
      const componentProps = nextData?.props?.pageProps?.componentProps;

      const zpid = String(
        componentProps?.zpid ??
        componentProps?.searchPageStateParams?.zpid ??
        this.getZpidFromUrl()
      );

      const lat = componentProps?.searchPageStateParams?.query?.latitude;
      const lng = componentProps?.searchPageStateParams?.query?.longitude;

      if (!lat || !lng) {
        console.warn('[ZillowEnricher] Could not extract lat/lng from __NEXT_DATA__');
        return null;
      }

      return {
        zpid,
        address: this.getAddressFromUrl(),
        lat: parseFloat(lat),
        lng: parseFloat(lng),
      };
    } catch (err) {
      console.error('[ZillowEnricher] Error parsing __NEXT_DATA__:', err);
      return null;
    }
  }
}
