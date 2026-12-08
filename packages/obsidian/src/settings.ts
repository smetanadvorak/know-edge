/**
 * Plugin settings and settings tab.
 * device name is stored in local storage (not in data.json), because data.json is synced between devices.
 *
 * prompt:
 *   5. ok, what gui can we get?  (settings: device name, fsrs parameters, folders)
 *   I'd like to add new type of knowledge: a table, where the hidden answers are in cells. Rating is table-wide.
 *   Optionally, allow presenting the table with x% of cells filled, at random, when practicing.
 */
import { PluginSettingTab, Setting, type App } from 'obsidian';
import type KnowEdgePlugin from './main';

export interface KnowEdgeSettings
{
  deck_folder: string;
  log_folder: string;
  request_retention: number;
  maximum_interval: number;
  // default share (%) of table answer cells shown filled in review
  table_prefill: number;
}

export const DEFAULT_SETTINGS: KnowEdgeSettings = {
  deck_folder: 'decks',
  log_folder: 'know-edge-logs',
  request_retention: 0.9,
  maximum_interval: 36500,
  table_prefill: 0,
};

export class KnowEdgeSettingTab extends PluginSettingTab
{
  constructor(app: App, private plugin: KnowEdgePlugin)
  {
    super(app, plugin);
  }

  display(): void
  {
    const { containerEl } = this;
    containerEl.empty();
    const settings = this.plugin.settings;

    new Setting(containerEl)
      .setName('Deck folder')
      .setDesc('Every markdown file in this folder is a deck.')
      .addText((t) => t.setValue(settings.deck_folder).onChange(async (v) =>
      {
        settings.deck_folder = v.trim();
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('Log folder')
      .setDesc('Review logs, one file per device.')
      .addText((t) => t.setValue(settings.log_folder).onChange(async (v) =>
      {
        settings.log_folder = v.trim();
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('Device name')
      .setDesc('Unique per device. Names this device\'s log file. Not synced.')
      .addText((t) => t.setValue(this.plugin.device).onChange((v) => this.plugin.setDevice(v.trim())));

    new Setting(containerEl)
      .setName('Requested retention')
      .setDesc('FSRS target recall probability, 0.7–0.99.')
      .addText((t) => t.setValue(String(settings.request_retention)).onChange(async (v) =>
      {
        settings.request_retention = Number(v);
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('Maximum interval (days)')
      .addText((t) => t.setValue(String(settings.maximum_interval)).onChange(async (v) =>
      {
        settings.maximum_interval = Number(v);
        await this.plugin.saveSettings();
      }));

    new Setting(containerEl)
      .setName('Table prefill (%)')
      .setDesc('Default share of table answer cells shown filled in review, 0–100. A table can set its own with "T: n%".')
      .addText((t) => t.setValue(String(settings.table_prefill)).onChange(async (v) =>
      {
        settings.table_prefill = Math.max(0, Math.min(100, Number(v) || 0));
        await this.plugin.saveSettings();
      }));
  }
}
