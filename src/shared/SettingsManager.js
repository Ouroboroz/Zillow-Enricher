import {
  STORAGE_KEY_SETTINGS,
  DEFAULT_ENABLED_LINES,
  DEFAULT_HIGHLIGHT_STORES,
} from './constants.js';

export class SettingsManager {
  /**
   * @returns {Promise<{
   *   locations: {label:string, address:string}[],
   *   googleApiKey: string,
   *   enabledLines: string[],
   *   highlightStores: string[],
   * }>}
   */
  async getSettings() {
    const result = await chrome.storage.sync.get(STORAGE_KEY_SETTINGS);
    const saved = result[STORAGE_KEY_SETTINGS] ?? {};
    return {
      locations:       saved.locations       ?? [],
      googleApiKey:    saved.googleApiKey    ?? '',
      enabledLines:    saved.enabledLines    ?? DEFAULT_ENABLED_LINES,
      highlightStores: saved.highlightStores ?? [...DEFAULT_HIGHLIGHT_STORES],
    };
  }

  async saveSettings(settings) {
    await chrome.storage.sync.set({ [STORAGE_KEY_SETTINGS]: settings });
  }

  /** True only if at least one location and an API key are configured. */
  async hasCommuteConfig() {
    const s = await this.getSettings();
    return s.locations?.length > 0 && Boolean(s.googleApiKey?.trim());
  }
}
