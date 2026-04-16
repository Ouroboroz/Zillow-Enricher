const PANEL_ID = 'ze-panel';

export class PanelInjector {
  constructor() {
    this._panel = null;
    this._expanded = false;
  }

  /**
   * Creates the floating panel with per-section spinners.
   * @param {boolean} [autoExpand]
   */
  showLoading(autoExpand = false) {
    this._removeExisting();
    this._panel = this._createPanel();
    this._setContent(`
      <div id="ze-transit-section">${this._transitSpinner()}</div>
      <div id="ze-groceries-section">${this._groceriesSpinner()}</div>
    `);
    document.body.appendChild(this._panel);
    this._expanded = autoExpand;
    if (autoExpand) this._panel.classList.add('ze-open');
  }

  /** Returns true if the content drawer is currently open. */
  isExpanded() {
    return this._expanded;
  }

  /** Replaces the transit section with loaded data. */
  injectTransit({ commutes, nearestStops }) {
    this._setSection('ze-transit-section', this._buildTransitHTML(commutes, nearestStops));
  }

  /** Replaces the groceries section with loaded data. */
  injectGroceries({ groceries, groceriesFailed }) {
    this._setSection('ze-groceries-section', this._buildGroceriesHTML(groceries, groceriesFailed));
  }

  /** Shows a spinner in the groceries section (used by the retry button). */
  showGroceriesLoading() {
    this._setSection('ze-groceries-section', this._groceriesSpinner());
  }

  /** Shows a fatal error that replaces the whole panel content. */
  showError(message) {
    if (!this._panel) return;
    this._setContent(`
      <div class="ze-row ze-error">
        <span class="ze-icon">⚠️</span>
        <span>${message}</span>
      </div>
    `);
  }

  cleanup() {
    this._removeExisting();
    this._panel = null;
    this._expanded = false;
  }

  // ── private ──────────────────────────────────────────────

  _createPanel() {
    const panel = document.createElement('div');
    panel.id = PANEL_ID;

    const toggle = document.createElement('button');
    toggle.id = 'ze-toggle';
    toggle.title = 'Zillow Enricher';
    toggle.textContent = '🚇';
    toggle.addEventListener('click', () => this._toggleExpanded());

    const content = document.createElement('div');
    content.id = 'ze-content';

    panel.appendChild(toggle);
    panel.appendChild(content);
    return panel;
  }

  _setContent(html) {
    if (!this._panel) return;
    this._panel.querySelector('#ze-content').innerHTML = html;
  }

  _setSection(id, html) {
    if (!this._panel) return;
    const el = this._panel.querySelector(`#${id}`);
    if (el) el.innerHTML = html;
  }

  _toggleExpanded() {
    this._expanded = !this._expanded;
    this._panel.classList.toggle('ze-open', this._expanded);
  }

  _removeExisting() {
    document.getElementById(PANEL_ID)?.remove();
  }

  _transitSpinner() {
    return `<div class="ze-row">
      <span class="ze-icon">🚇</span>
      <span class="ze-label">Transit</span>
      <span class="ze-value"><span class="ze-spinner"></span></span>
    </div>`;
  }

  _groceriesSpinner() {
    return `<div class="ze-row">
      <span class="ze-icon">🛒</span>
      <span class="ze-label">Groceries</span>
      <span class="ze-value"><span class="ze-spinner"></span></span>
    </div>`;
  }

  _buildTransitHTML(commutes, nearestStops) {
    const rows = [];

    if (commutes?.length) {
      for (const c of commutes) {
        if (c.transit === null) continue;
        let row = `<div class="ze-row">
          <span class="ze-icon">🚇</span>
          <span class="ze-label">${c.label}</span>
          <span class="ze-value">${c.transit} min`;
        if (c.walking !== null) row += ` · ${c.walking} min walk`;
        row += `</span></div>`;
        rows.push(row);
      }
    }

    if (nearestStops?.length) {
      const stopRows = nearestStops.map(({ line, stopName, distanceMi }) => `
        <div class="ze-stop-row">
          <span class="ze-line-badge ze-line-${line.toLowerCase()}">${line}</span>
          <span>${stopName} <span class="ze-muted">· ${distanceMi} mi</span></span>
        </div>
      `).join('');
      rows.push(`<div class="ze-row">
        <span class="ze-icon">🚉</span>
        <span class="ze-label">T Lines</span>
        <span class="ze-value">${stopRows}</span>
      </div>`);
    }

    return rows.length ? rows.join('') : `<div class="ze-row ze-muted">No transit data.</div>`;
  }

  _buildGroceriesHTML(groceries, groceriesFailed) {
    if (groceriesFailed) {
      return `<div class="ze-row">
        <span class="ze-icon">🛒</span>
        <span class="ze-label">Groceries</span>
        <span class="ze-value ze-muted">Unavailable
          <button class="ze-reload-btn" id="ze-reload-groceries">↺ Retry</button>
        </span>
      </div>`;
    }

    if (groceries?.length) {
      const stores = groceries.map(g =>
        `<div class="ze-store ${g.highlight ? 'ze-store-highlight' : ''}">${g.name} <span class="ze-dist">${g.distanceMi} mi</span></div>`
      ).join('');
      return `<div class="ze-row">
        <span class="ze-icon">🛒</span>
        <span class="ze-label">Groceries</span>
        <span class="ze-value">${stores}</span>
      </div>`;
    }

    return `<div class="ze-row ze-muted">No grocery stores found.</div>`;
  }
}
