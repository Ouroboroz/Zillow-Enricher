const PANEL_ID = 'ze-panel';

export class PanelInjector {
  constructor() {
    this._panel = null;
    this._expanded = false;
  }

  /**
   * Creates the floating panel and attaches it to document.body.
   * Shows a loading skeleton immediately.
   */
  showLoading() {
    this._removeExisting();
    this._panel = this._createPanel();
    this._setContent(`
      <div class="ze-row ze-skeleton">
        <span class="ze-skel-block" style="width:140px"></span>
      </div>
      <div class="ze-row ze-skeleton">
        <span class="ze-skel-block" style="width:200px"></span>
      </div>
      <div class="ze-row ze-skeleton">
        <span class="ze-skel-block" style="width:240px"></span>
      </div>
    `);
    document.body.appendChild(this._panel);
  }

  /**
   * Replaces skeleton with real enrichment data.
   */
  inject(data) {
    if (!this._panel) return;
    this._setContent(this._buildHTML(data));
  }

  /**
   * Shows an error state inside the panel.
   */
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

  _toggleExpanded() {
    this._expanded = !this._expanded;
    this._panel.classList.toggle('ze-open', this._expanded);
  }

  _removeExisting() {
    document.getElementById(PANEL_ID)?.remove();
  }

  _buildHTML({ commutes, nearestStops, groceries, groceriesFailed }) {
    const rows = [];

    // Commute times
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

    // Nearest stop per line
    if (nearestStops?.length) {
      const stopRows = nearestStops.map(({ line, stopName, walkMinutes }) => `
        <div class="ze-stop-row">
          <span class="ze-line-badge ze-line-${line.toLowerCase()}">${line}</span>
          <span>${stopName} <span class="ze-muted">· ${walkMinutes} min walk</span></span>
        </div>
      `).join('');
      rows.push(`<div class="ze-row">
        <span class="ze-icon">🚉</span>
        <span class="ze-label">T Lines</span>
        <span class="ze-value">${stopRows}</span>
      </div>`);
    }

    // Grocery stores
    if (groceries?.length) {
      const stores = groceries.map(g =>
        `<div class="ze-store ${g.highlight ? 'ze-store-highlight' : ''}">${g.name} <span class="ze-dist">${g.distanceMi} mi</span></div>`
      ).join('');
      rows.push(`<div class="ze-row">
        <span class="ze-icon">🛒</span>
        <span class="ze-label">Groceries</span>
        <span class="ze-value">${stores}</span>
      </div>`);
    } else if (groceriesFailed) {
      rows.push(`<div class="ze-row">
        <span class="ze-icon">🛒</span>
        <span class="ze-label">Groceries</span>
        <span class="ze-value ze-muted">Unavailable
          <button class="ze-reload-btn" id="ze-reload-groceries">↺ Retry</button>
        </span>
      </div>`);
    }

    if (rows.length === 0) {
      rows.push(`<div class="ze-row ze-muted">No data available.</div>`);
    }

    return rows.join('');
  }
}
