import { STORAGE_KEY_SETTINGS } from '../shared/constants.js';

export class SettingsManager {
  /**
   * @returns {Promise<{ locations: {label,address}[], googleApiKey: string }>}
   */
  async getSettings() {
    const result = await chrome.storage.sync.get(STORAGE_KEY_SETTINGS);
    return result[STORAGE_KEY_SETTINGS] ?? { locations: [], googleApiKey: '' };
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
