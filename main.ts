import {
	App,
	ItemView,
	Notice,
	Plugin,
	TFile,
	TFolder,
	WorkspaceLeaf,
	getAllTags,
	debounce,
	setIcon
} from 'obsidian';

// Import the extracted renderer
import { GameRenderer, GameConfig, ArrayMode } from './game-renderer';

// ------------------------------------------------------------
// Constants & Types (Plugin Specific)
// ------------------------------------------------------------

const VIEW_TYPE_PROPERTY_TEST = 'property-test-view';
type SourceType = 'folder' | 'tag';
type SelectionMode = 'random' | 'manual';

interface SavedGameEntry {
	id: string;
	name: string;
	config: GameConfig;
}

interface PropertyTestSettings {
	savedGames: SavedGameEntry[];
}

const DEFAULT_SETTINGS: PropertyTestSettings = {
	savedGames: []
};

interface PropertyStats {
	key: string;
	count: number;
	total: number;
	percentage: number;
}

// ------------------------------------------------------------
// The Main Plugin Class
// ------------------------------------------------------------

export default class PropertyTestPlugin extends Plugin {
	settings: PropertyTestSettings;
	view: PropertyTestView | null = null;

	async onload() {
		await this.loadSettings();

		this.registerView(
			VIEW_TYPE_PROPERTY_TEST,
			(leaf) => {
				this.view = new PropertyTestView(leaf, this);
				return this.view;
			}
		);

		this.addRibbonIcon('dice', 'Start Property Game', () => {
			this.activateView();
		});

		this.addCommand({
			id: 'open-property-test-view',
			name: 'Open Property Game',
			callback: () => {
				this.activateView();
			},
		});

		this.registerMarkdownCodeBlockProcessor('property-match-game', (source, el, ctx) => {
			this.renderGameButton(source, el);
		});

		this.addStyle();
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async activateView(configToLoad?: GameConfig) {
		const { workspace } = this.app;
		let leaf: WorkspaceLeaf | null = null;
		const leaves = workspace.getLeavesOfType(VIEW_TYPE_PROPERTY_TEST);

		if (leaves.length > 0) {
			leaf = leaves[0];
		} else {
			leaf = workspace.getLeaf(true);
			await leaf.setViewState({ type: VIEW_TYPE_PROPERTY_TEST, active: true });
		}
		
		workspace.revealLeaf(leaf);

		if (configToLoad && leaf.view instanceof PropertyTestView) {
			leaf.view.loadConfigAndStart(configToLoad);
		}
	}

	renderGameButton(source: string, el: HTMLElement) {
		const container = el.createEl('div', { cls: 'pt-code-block-container' });
		let config: GameConfig | null = null;
		let errorMsg = '';

		// 1. Check for ID format: "ID: 'my-game-id'"
		const idMatch = source.match(/^ID:\s*['"]?([^'"]+)['"]?$/m);

		if (idMatch) {
			const gameId = idMatch[1];
			const savedGame = this.settings.savedGames.find(g => g.id === gameId);
			
			if (savedGame) {
				config = savedGame.config;
				config.name = savedGame.name; 
			} else {
				errorMsg = `Game ID '${gameId}' not found.`;
			}
		} else {
			// 2. Fallback: JSON
			try {
				config = JSON.parse(source) as GameConfig;
			} catch (e) {
				errorMsg = 'Invalid configuration.';
			}
		}

		if (errorMsg) {
			el.createEl('div', { text: errorMsg, cls: 'pt-error', attr: { style: 'color: var(--text-error); padding: 10px; border: 1px solid var(--text-error); border-radius: 4px;' } });
			return;
		}

		if (config) {
			const btn = container.createEl('button', { cls: 'pt-game-launch-btn' });
			const iconSpan = btn.createEl('span', { cls: 'pt-btn-icon' });
			setIcon(iconSpan, 'dice');
			const textDiv = btn.createEl('div', { cls: 'pt-btn-text' });
			textDiv.createEl('div', { cls: 'pt-btn-title', text: config.name || 'Play Property Game' });
			if (config.description) {
				textDiv.createEl('div', { cls: 'pt-btn-desc', text: config.description });
			}
			btn.onclick = () => { this.activateView(config!); };
		}
	}

addStyle() {
		const css = `
			/* General Layout */
			.pt-container { display: flex; flex-direction: column; height: 100%; overflow: hidden; padding: 0; }
			.pt-setup-scroll { flex: 1; overflow-y: auto; padding: 20px; max-width: 900px; margin: 0 auto; width: 100%; }
			.pt-section { margin-bottom: 1.5rem; border-bottom: 1px solid var(--background-modifier-border); padding-bottom: 1rem; }
			.pt-controls { display: flex; gap: 10px; margin-bottom: 10px; align-items: center; flex-wrap: wrap; }
			.pt-search-box { flex: 1; min-width: 200px; max-width: 300px; }
			
			/* Saved Games */
			.pt-saved-games-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; margin-bottom: 15px; }
			.pt-saved-card { background: var(--background-secondary); border: 1px solid var(--background-modifier-border); padding: 10px; border-radius: 6px; display: flex; flex-direction: column; gap: 5px; position: relative; }
			.pt-saved-card.is-active { border-color: var(--interactive-accent); box-shadow: 0 0 0 1px var(--interactive-accent); }
			.pt-saved-card-header { font-weight: bold; display: flex; justify-content: space-between; align-items: center; }
			.pt-saved-card-desc { font-size: 0.8em; color: var(--text-muted); }
			.pt-saved-card-actions { display: flex; gap: 5px; margin-top: auto; padding-top: 8px; }
			
			/* Editing Panel */
			.pt-edit-panel { background: var(--background-secondary-alt); padding: 15px; border-radius: 8px; border: 1px solid var(--interactive-accent); margin-bottom: 15px; }
			.pt-edit-header { font-weight: bold; margin-bottom: 10px; color: var(--interactive-accent); }

			/* Buttons/Lists */
			.pt-game-launch-btn { display: flex; align-items: center; gap: 12px; padding: 12px 20px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; border-radius: 6px; cursor: pointer; width: 100%; max-width: 400px; text-align: left; }
			.pt-list-box { max-height: 200px; overflow-y: auto; border: 1px solid var(--background-modifier-border); border-radius: 4px; padding: 5px; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 5px; }
			.pt-list-item { padding: 4px 8px; cursor: pointer; border-radius: 4px; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 0.9em; }
			.pt-list-item:hover { background-color: var(--background-modifier-hover); }
			.pt-list-item.is-selected { background-color: var(--interactive-accent); color: var(--text-on-accent); }
			.pt-list-item.is-partial { background-color: var(--background-modifier-warning); border-left: 3px solid var(--color-orange); }
			
			/* Game Interface Styles */
			.pt-game-header-bar { padding: 10px 20px; border-bottom: 1px solid var(--background-modifier-border); flex-shrink: 0; background: var(--background-primary); display: flex; align-items: center; justify-content: space-between; gap: 15px; flex-wrap: wrap; }
			.pt-stats { display: flex; gap: 15px; font-size: 0.9em; flex-wrap: wrap; }
			.pt-bank { padding: 15px 20px; background: var(--background-secondary); border-bottom: 1px solid var(--background-modifier-border); flex-shrink: 0; overflow-y: auto; z-index: 5; transition: height 0.2s ease; }
			.pt-bank-pool { display: flex; flex-wrap: wrap; gap: 8px; min-height: 40px; }
			.pt-table-scroll-area { flex-grow: 1; overflow: auto; padding: 20px; position: relative; }
			.pt-draggable { background: var(--interactive-normal); border: 1px solid var(--background-modifier-border); padding: 6px 12px; border-radius: 16px; cursor: grab; user-select: none; box-shadow: 0 2px 4px rgba(0,0,0,0.1); display: inline-flex; align-items: center; gap: 5px; font-size: 0.9em; touch-action: none; color: var(--text-normal); }
			.pt-draggable.is-dragging { opacity: 0.5; }
			.pt-draggable-ghost { position: fixed; pointer-events: none; z-index: 9999; opacity: 0.8; transform: scale(1.05); box-shadow: 0 5px 15px rgba(0,0,0,0.3); background: var(--interactive-accent); color: var(--text-on-accent); }
			.pt-draggable.locked { opacity: 0.95; cursor: default; background: var(--color-green); color: white; border: none; }
			.pt-drop-content .pt-draggable.truncated { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: inline-block; max-width: 50ch; vertical-align: bottom; }
			
			/* --- UPDATED PILL STYLE BELOW --- */
			.pt-array-pill { 
				background: var(--code-background); 
				color: var(--text-normal);
				border: 1px solid var(--background-modifier-border);
				padding: 2px 8px; 
				border-radius: 4px; 
				font-size: 0.85em; 
			}
			/* -------------------------------- */

			.pt-game-table { width: 100%; border-collapse: separate; border-spacing: 0; }
			.pt-game-table th { position: sticky; top: 0; z-index: 2; background: var(--background-primary); box-shadow: 0 2px 0 var(--background-modifier-border); padding: 12px 8px; }
			.pt-game-table td { border: 1px solid var(--background-modifier-border); padding: 8px; vertical-align: middle; min-width: 120px; max-width: 450px; position: relative; }
			.pt-game-table td:first-child { position: sticky; left: 0; background: var(--background-primary); z-index: 1; min-width: 150px; }
			.pt-drop-zone { min-height: 50px; transition: all 0.2s; position: relative; }
			.pt-drop-zone.expanded { max-width: none !important; width: auto; z-index: 10; box-shadow: 0 0 10px rgba(0,0,0,0.2); background: var(--background-primary); }
			.pt-drop-content { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 40px; }
			.pt-drop-zone.drag-over { background: var(--interactive-accent-hover); box-shadow: inset 0 0 0 2px var(--interactive-accent); }
			.pt-drop-zone.pt-correct { background: rgba(var(--color-green-rgb), 0.15); border-color: var(--color-green); }
			.pt-drop-zone.pt-wrong { background: rgba(var(--color-red-rgb), 0.2); animation: shake 0.3s; }
			.pt-missing { color: var(--text-muted); font-style: italic; background: var(--background-secondary-alt); text-align: center; }
			@keyframes shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-5px); } 50% { transform: translateX(5px); } 75% { transform: translateX(-5px); } }
			.pt-victory { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: var(--background-primary); border: 2px solid var(--color-green); padding: 40px 60px; border-radius: 12px; box-shadow: 0 10px 40px rgba(0,0,0,0.5); z-index: 999; text-align: center; cursor: pointer; }
		`;
		const styleId = 'pt-styles';
		let styleEl = document.getElementById(styleId);
		if(!styleEl) {
			styleEl = document.createElement('style');
			styleEl.id = styleId;
			document.head.appendChild(styleEl);
		}
		styleEl.textContent = css;
	}
}

// ------------------------------------------------------------
// The View
// ------------------------------------------------------------

class PropertyTestView extends ItemView {
	private plugin: PropertyTestPlugin;
	private activeSavedGameId: string | null = null; // Track if we are editing an existing game
	private config: GameConfig = {
		sourceType: 'folder',
		sourceValue: '',
		selectionMode: 'random',
		numberOfNotes: 5,
		selectedFilePaths: new Set(),
		selectedProperties: new Set(),
		arrayMode: 'grouped',
		bankHeight: 25
	};

	private availableFiles: TFile[] = [];
	private debouncedSearch: (callback: () => void) => void;

	constructor(leaf: WorkspaceLeaf, plugin: PropertyTestPlugin) {
		super(leaf);
		this.plugin = plugin;
		this.debouncedSearch = debounce((callback: () => void) => callback(), 300, true);
	}

	getViewType() { return VIEW_TYPE_PROPERTY_TEST; }
	getDisplayText() { return 'Property Game'; }
	getIcon() { return 'dice'; }

	async onOpen() {
		this.renderSetup();
	}

	// --------------------------------------------------------
	// UI: Setup Wizard
	// --------------------------------------------------------
	
	async renderSetup() {
		const container = this.containerEl.children[1];
		container.empty();
		container.addClass('pt-container');
		
		const scrollContainer = container.createEl('div', { cls: 'pt-setup-scroll' });
		
		// Header with status
		const h2 = scrollContainer.createEl('h2', { text: 'Game Setup' });
		if (this.activeSavedGameId) {
			h2.createEl('span', { text: ' (Editing Mode)', attr: { style: 'font-size: 0.6em; color: var(--interactive-accent); margin-left: 10px;' } });
		}

		// --- 0. Saved Games Management ---
		const savedSection = scrollContainer.createEl('div', { cls: 'pt-section' });
		savedSection.createEl('h3', { text: '💾 Saved Games' });
		
		// A) Saving / Updating Controls
		const saveContainer = savedSection.createEl('div', { cls: this.activeSavedGameId ? 'pt-edit-panel' : '' });
		
		if (this.activeSavedGameId) {
			saveContainer.createEl('div', { cls: 'pt-edit-header', text: 'Editing Active Game' });
		}

		const saveControls = saveContainer.createEl('div', { cls: 'pt-controls' });
		
		// Pre-fill inputs if editing
		const currentName = this.config.name || '';
		const currentDesc = this.config.description || '';

		const saveNameInput = saveControls.createEl('input', { type: 'text', placeholder: 'Name...', value: currentName });
		const saveDescInput = saveControls.createEl('input', { type: 'text', placeholder: 'Description...', value: currentDesc });
		
		// Dynamic Buttons
		if (this.activeSavedGameId) {
			// Update Button
			const updateBtn = saveControls.createEl('button', { text: 'Update Game', cls: 'mod-cta' });
			updateBtn.onclick = async () => {
				if (!saveNameInput.value) { new Notice('Enter a name'); return; }
				await this.updateSavedGame(this.activeSavedGameId!, saveNameInput.value, saveDescInput.value);
			};

			// Save as New Button
			saveControls.createEl('button', { text: 'Save as New' }).onclick = async () => {
				if (!saveNameInput.value) { new Notice('Enter a name'); return; }
				await this.saveNewConfig(saveNameInput.value, saveDescInput.value);
			};

			// Cancel Editing
			const cancelBtn = saveControls.createEl('button', { text: '❌' });
			cancelBtn.onclick = () => {
				this.activeSavedGameId = null;
				this.config.name = '';
				this.config.description = '';
				this.renderSetup();
			};
		} else {
			// Save New Button Only
			saveControls.createEl('button', { text: 'Save Current Setup' }).onclick = async () => {
				if (!saveNameInput.value) { new Notice('Enter a name'); return; }
				await this.saveNewConfig(saveNameInput.value, saveDescInput.value);
			};
		}

		// B) List of Saved Games
		if (this.plugin.settings.savedGames.length > 0) {
			const savedList = savedSection.createEl('div', { cls: 'pt-saved-games-list' });
			this.plugin.settings.savedGames.forEach(game => {
				const isEditing = game.id === this.activeSavedGameId;
				const card = savedList.createEl('div', { cls: `pt-saved-card ${isEditing ? 'is-active' : ''}` });
				
				const header = card.createEl('div', { cls: 'pt-saved-card-header', text: game.name });
				if (isEditing) header.style.color = 'var(--interactive-accent)';

				if (game.config.description) card.createEl('div', { cls: 'pt-saved-card-desc', text: game.config.description });
				card.createEl('div', { cls: 'pt-saved-card-desc', text: `${game.config.sourceType}: ${game.config.sourceValue}` });
				
				const actions = card.createEl('div', { cls: 'pt-saved-card-actions' });
				
				// LOAD
				actions.createEl('button', { text: '▶ Load' }).onclick = () => { this.loadSavedGame(game); };
				
				// COPY ID
				actions.createEl('button', { text: '📋 ID' }).onclick = () => { 
					this.copySavedGameId(game.id); 
				};

				// DELETE
				const delBtn = actions.createEl('button', { text: '🗑️' });
				delBtn.style.color = 'var(--text-error)';
				delBtn.onclick = async () => {
					this.plugin.settings.savedGames = this.plugin.settings.savedGames.filter(g => g.id !== game.id);
					// If we deleted the one we are editing, clear edit mode
					if (this.activeSavedGameId === game.id) this.activeSavedGameId = null;
					await this.plugin.saveSettings();
					this.renderSetup();
				};
			});
		}

		// --- 1. Source Selection ---
		const sourceSection = scrollContainer.createEl('div', { cls: 'pt-section' });
		sourceSection.createEl('h3', { text: '1. Source' });
		const sourceControls = sourceSection.createEl('div', { cls: 'pt-controls' });
		
		const typeSelect = sourceControls.createEl('select');
		typeSelect.createEl('option', { value: 'folder', text: 'Folder' });
		typeSelect.createEl('option', { value: 'tag', text: 'Tag' });
		typeSelect.value = this.config.sourceType;
		
		const searchInput = sourceControls.createEl('input', { 
			cls: 'pt-search-box', type: 'text', attr: { placeholder: 'Search source...' },
			value: this.config.sourceValue
		});
		
		const listContainer = sourceSection.createEl('div', { cls: 'pt-list-box' });

		const populateSourceList = () => {
			listContainer.empty();
			const filter = searchInput.value.toLowerCase();
			const isFolder = typeSelect.value === 'folder';
			let items: string[] = [];

			if (isFolder) {
				items = this.app.vault.getAllLoadedFiles().filter(f => f instanceof TFolder).map(f => f.path);
			} else {
				const tags = (this.app.metadataCache as any).getTags();
				items = tags ? Object.keys(tags) : [];
			}
			const filtered = items.filter(item => item.toLowerCase().includes(filter)).sort();
			if (filtered.length === 0) {
				listContainer.createEl('div', { text: 'No matches found', cls: 'pt-list-item', attr: { style: 'opacity: 0.6;' } });
				return;
			}
			filtered.forEach(item => {
				const el = listContainer.createEl('div', { cls: `pt-list-item ${this.config.sourceValue === item ? 'is-selected' : ''}`, text: item });
				el.onclick = () => {
					this.config.sourceValue = item;
					this.config.selectedFilePaths = new Set(); 
					this.config.selectedProperties = new Set(); 
					populateSourceList(); 
					this.fetchAvailableNotes(); 
					renderNoteSection(); 
					updatePropertySection();
				};
			});
		};

		typeSelect.onchange = () => {
			this.config.sourceType = typeSelect.value as SourceType;
			this.config.sourceValue = '';
			this.config.selectedFilePaths = new Set();
			this.config.selectedProperties = new Set();
			searchInput.value = '';
			populateSourceList();
			renderNoteSection();
			updatePropertySection();
		};
		searchInput.oninput = () => { this.debouncedSearch(() => populateSourceList()); };
		populateSourceList();


		// --- 2. Note Selection ---
		const noteSection = scrollContainer.createEl('div', { cls: 'pt-section' });
		const renderNoteSection = () => {
			noteSection.empty();
			noteSection.createEl('h3', { text: `2. Notes (${this.availableFiles.length} found)` });

			if(this.availableFiles.length === 0) return;

			const controls = noteSection.createEl('div', { cls: 'pt-controls' });
			const modeSelect = controls.createEl('select');
			modeSelect.createEl('option', { value: 'random', text: 'Random Selection' });
			modeSelect.createEl('option', { value: 'manual', text: 'Manual Selection' });
			modeSelect.value = this.config.selectionMode;

			const contentArea = noteSection.createEl('div');

			const updateNoteView = () => {
				contentArea.empty();
				if (modeSelect.value === 'random') {
					const wrapper = contentArea.createEl('div', { cls: 'pt-controls' });
					wrapper.createEl('span', { text: 'Count: ' });
					const numInput = wrapper.createEl('input', { type: 'number', value: String(this.config.numberOfNotes), attr: { min: '1', max: String(this.availableFiles.length) } });
					numInput.style.width = '80px';
					numInput.oninput = () => {
						const val = parseInt(numInput.value);
						if (val > 0 && val <= this.availableFiles.length) this.config.numberOfNotes = val;
					};
				} else {
					const btnRow = contentArea.createEl('div', { cls: 'pt-controls' });
					const selSet = this.config.selectedFilePaths as Set<string>;
					const selectedCount = contentArea.createEl('div', { cls: 'pt-info' });
					
					btnRow.createEl('button', { text: 'Select All' }).onclick = () => { 
						this.availableFiles.forEach(f => selSet.add(f.path)); renderFileList(); updatePropertySection(); 
					};
					btnRow.createEl('button', { text: 'Deselect All' }).onclick = () => { 
						selSet.clear(); renderFileList(); updatePropertySection(); 
					};
					
					const fileList = contentArea.createEl('div', { cls: 'pt-list-box' });
					const renderFileList = () => {
						fileList.empty();
						selectedCount.textContent = `Selected: ${selSet.size} / ${this.availableFiles.length}`;
						this.availableFiles.forEach(file => {
							const isSelected = selSet.has(file.path);
							const item = fileList.createEl('div', { cls: `pt-list-item ${isSelected ? 'is-selected' : ''}`, text: file.basename });
							item.onclick = () => {
								if(isSelected) selSet.delete(file.path); else selSet.add(file.path);
								renderFileList(); updatePropertySection();
							};
						});
					};
					renderFileList();
				}
			};

			modeSelect.onchange = () => {
				this.config.selectionMode = modeSelect.value as SelectionMode;
				if(this.config.selectionMode === 'manual') this.config.selectedFilePaths = new Set();
				updateNoteView(); updatePropertySection();
			};
			updateNoteView();
		};


		// --- 3. Properties & Settings ---
		const propSection = scrollContainer.createEl('div', { cls: 'pt-section' });
		const updatePropertySection = () => {
			propSection.empty();
			propSection.createEl('h3', { text: '3. Properties & Settings' });

			let filesToScan = this.config.selectionMode === 'manual' 
				? this.availableFiles.filter(f => (this.config.selectedFilePaths as Set<string>).has(f.path)) 
				: this.availableFiles;

			if (filesToScan.length === 0) return;

			const propertyStats = new Map<string, PropertyStats>();
			filesToScan.forEach(f => {
				const cache = this.app.metadataCache.getFileCache(f);
				if (cache?.frontmatter) {
					Object.keys(cache.frontmatter).forEach(key => {
						if (key === 'position') return;
						if (!propertyStats.has(key)) propertyStats.set(key, { key, count: 0, total: filesToScan.length, percentage: 0 });
						propertyStats.get(key)!.count++;
					});
				}
			});
			propertyStats.forEach(stat => { stat.percentage = Math.round((stat.count / stat.total) * 100); });

			if (propertyStats.size === 0) {
				propSection.createEl('p', { text: 'No properties found.' });
				return;
			}

			// --- SETTINGS CONTROLS ---
			const settingDiv = propSection.createEl('div', { cls: 'pt-controls', attr: { style: 'background: var(--background-secondary); padding: 10px; border-radius: 4px;' } });
			
			// Array Mode
			settingDiv.createEl('span', { text: 'Array Mode:' });
			const arraySelect = settingDiv.createEl('select');
			arraySelect.createEl('option', { value: 'grouped', text: 'Grouped' });
			arraySelect.createEl('option', { value: 'separate', text: 'Separate' });
			arraySelect.value = this.config.arrayMode;
			arraySelect.onchange = () => this.config.arrayMode = arraySelect.value as ArrayMode;

			// Bank Height Setting
			const heightControl = settingDiv.createEl('div');
			heightControl.style.marginLeft = '15px';
			heightControl.createEl('span', { text: 'Bank Height: ' });
			const heightInput = heightControl.createEl('input', { type: 'number', attr: { min: 10, max: 60 } });
			heightInput.value = String(this.config.bankHeight);
			heightInput.style.width = '60px';
			heightInput.oninput = () => { this.config.bankHeight = parseInt(heightInput.value) || 25; };

			const propSet = this.config.selectedProperties as Set<string>;
			const propList = propSection.createEl('div', { cls: 'pt-list-box', attr: { style: 'margin-top:10px;' } });
			
			const sortedStats = Array.from(propertyStats.values()).sort((a, b) => b.percentage - a.percentage || a.key.localeCompare(b.key));
			sortedStats.forEach(stat => {
				const isPartial = stat.percentage < 100;
				const isSel = propSet.has(stat.key);
				const item = propList.createEl('div', { cls: `pt-list-item ${isSel ? 'is-selected' : ''} ${isPartial && !isSel ? 'is-partial' : ''}` });
				item.createEl('span', { text: stat.key });
				item.createEl('span', { cls: 'pt-property-badge', text: `${stat.count}/${stat.total}` });
				item.onclick = () => {
					if (propSet.has(stat.key)) { propSet.delete(stat.key); item.removeClass('is-selected'); if (isPartial) item.addClass('is-partial'); } 
					else { propSet.add(stat.key); item.addClass('is-selected'); item.removeClass('is-partial'); }
				};
			});
		};

		// --- Start Button ---
		const footer = scrollContainer.createEl('div', { attr: { style: 'margin-top: 2rem; padding-bottom: 2rem;' } });
		const startBtn = footer.createEl('button', { text: 'Start Game', cls: 'mod-cta' });
		startBtn.onclick = () => {
			if (!this.config.sourceValue) { new Notice('Select a source.'); return; }
			if (this.config.selectedProperties.size === 0) { new Notice('Select properties.'); return; }
			this.startGame();
		};

		if (this.config.sourceValue) {
			this.fetchAvailableNotes();
			renderNoteSection();
			updatePropertySection();
		}
	}

	async saveNewConfig(name: string, description: string) {
		const configToSave = this.prepareConfigForSave(name, description);
		const newId = Date.now().toString();
		
		this.plugin.settings.savedGames.push({ 
			id: newId, 
			name, 
			config: configToSave 
		});
		
		// Switch to editing the new game immediately
		this.activeSavedGameId = newId; 
		
		await this.plugin.saveSettings();
		new Notice('Game saved!');
		this.renderSetup();
	}

	async updateSavedGame(id: string, name: string, description: string) {
		const index = this.plugin.settings.savedGames.findIndex(g => g.id === id);
		if (index === -1) { new Notice('Error: Game not found'); return; }

		const configToSave = this.prepareConfigForSave(name, description);
		
		// Update the entry in place (ID remains constant)
		this.plugin.settings.savedGames[index].name = name;
		this.plugin.settings.savedGames[index].config = configToSave;

		await this.plugin.saveSettings();
		new Notice('Game updated!');
		this.renderSetup();
	}

	prepareConfigForSave(name: string, description: string): GameConfig {
		const config = { ...this.config };
		config.name = name;
		config.description = description;
		// Convert Sets to Arrays for JSON serialization
		if (config.selectedFilePaths instanceof Set) config.selectedFilePaths = Array.from(config.selectedFilePaths);
		if (config.selectedProperties instanceof Set) config.selectedProperties = Array.from(config.selectedProperties);
		return config as GameConfig;
	}

	loadSavedGame(game: SavedGameEntry) {
		const loadedConfig = { ...game.config };
		// Hydrate Sets from Arrays
		loadedConfig.selectedFilePaths = new Set(Array.isArray(game.config.selectedFilePaths) ? game.config.selectedFilePaths : []);
		loadedConfig.selectedProperties = new Set(Array.isArray(game.config.selectedProperties) ? game.config.selectedProperties : []);
		
		this.config = loadedConfig;
		this.activeSavedGameId = game.id; // Enter Edit Mode
		this.renderSetup();
		new Notice(`Loaded "${game.name}"`);
	}

	copySavedGameId(id: string) {
		navigator.clipboard.writeText(`\`\`\`property-match-game\nID: '${id}'\n\`\`\``);
		new Notice('Code block copied!');
	}
	
	public loadConfigAndStart(config: GameConfig) {
		const loadedConfig = { ...config };
		loadedConfig.selectedFilePaths = new Set(Array.isArray(config.selectedFilePaths) ? config.selectedFilePaths : []);
		loadedConfig.selectedProperties = new Set(Array.isArray(config.selectedProperties) ? config.selectedProperties : []);
		this.config = loadedConfig;
		this.fetchAvailableNotes();
		this.startGame();
	}

	fetchAvailableNotes() {
		let files = this.app.vault.getMarkdownFiles();
		if (this.config.sourceType === 'folder' && this.config.sourceValue && this.config.sourceValue !== '/') {
			files = files.filter(f => f.path.startsWith(this.config.sourceValue + '/'));
		} else if (this.config.sourceType === 'tag') {
			files = files.filter(f => {
				const tags = getAllTags(this.app.metadataCache.getFileCache(f));
				return tags?.some(t => t.toLowerCase() === this.config.sourceValue.toLowerCase());
			});
		}
		this.availableFiles = files;
	}

	shuffleArray<T>(array: T[]): T[] {
		const arr = [...array];
		for (let i = arr.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[arr[i], arr[j]] = [arr[j], arr[i]];
		}
		return arr;
	}

	startGame() {
		const container = this.containerEl.children[1] as HTMLElement;
		
		const selSet = this.config.selectedFilePaths as Set<string>;
		let finalFiles: TFile[] = [];

		if (this.config.selectionMode === 'manual') {
			finalFiles = this.availableFiles.filter(f => selSet.has(f.path));
		} else {
			const shuffled = this.shuffleArray(this.availableFiles);
			finalFiles = shuffled.slice(0, Math.min(this.config.numberOfNotes, shuffled.length));
		}

		if (finalFiles.length === 0) {
			new Notice('No files found.');
			this.renderSetup();
			return;
		}

		const renderer = new GameRenderer(
			this.app, 
			container, 
			this.config, 
			finalFiles, 
			() => this.renderSetup() 
		);
		
		renderer.startGame();
	}
}