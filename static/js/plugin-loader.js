/**
 * Plugin Loader System
 * Automatically loads and manages plugins
 */

class PluginLoader {
    constructor() {
        this.plugins = [];
        this.loadedPlugins = new Map();
    }

    async init() {
        await this.loadPluginList();
        this.generateSidebar();
        await this.loadPluginAssets();
        this.startClock();
    }

    async loadPluginList() {
        try {
            const response = await fetch('/api/plugins/list');
            const data = await response.json();
            
            if (data.ok) {
                this.plugins = data.plugins;
                console.log('✅ Loaded plugins:', this.plugins);
            }
        } catch (error) {
            console.error('❌ Failed to load plugins:', error);
        }
    }

    generateSidebar() {
        const sidebar = document.querySelector('.sidebar-nav');
        if (!sidebar) return;

        // Clear existing dynamic items (keep core nav items)
        const dynamicItems = sidebar.querySelectorAll('.nav-item:not(.nav-item-core), .sidebar-separator');
        dynamicItems.forEach(item => item.remove());

        // Add enabled plugins that should show in sidebar - RIGHT AFTER CORE ITEMS, NO SEPARATOR
        const visiblePlugins = this.plugins.filter(p => p.enabled && p.show_in_sidebar !== false);
        visiblePlugins
            .sort((a, b) => a.order - b.order)
            .forEach(plugin => {
                const navItem = document.createElement('button');
                navItem.className = 'nav-item nav-item-plugin';
                navItem.dataset.pluginId = plugin.id;
                navItem.innerHTML = `
                    <span style="font-size: 20px;">${plugin.icon}</span>
                    <span>${plugin.name}</span>
                `;
                
                navItem.addEventListener('click', () => {
                    this.activatePlugin(plugin.id);
                });
                
                sidebar.appendChild(navItem);
            });

        // Add spacer that pushes settings to bottom
        const spacer = document.createElement('div');
        spacer.style.flex = '1';
        sidebar.appendChild(spacer);

        // Add separator before settings
        const settingsSeparator = document.createElement('div');
        settingsSeparator.className = 'sidebar-separator';
        settingsSeparator.style.cssText = 'height: 1px; background: linear-gradient(90deg, transparent, #e4e4e7, transparent); margin: 1rem 0;';
        sidebar.appendChild(settingsSeparator);

        // Add settings button at the bottom
        const settingsItem = document.createElement('button');
        settingsItem.className = 'nav-item nav-item-settings';
        settingsItem.innerHTML = `
            <svg width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z"/>
                <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319z"/>
            </svg>
            <div style="display: flex; flex-direction: column; align-items: flex-start; flex: 1;">
                <span>Nustatymai</span>
                <span id="sidebarClock" style="font-size: 11px; font-weight: 500; color: var(--text-tertiary); margin-top: 2px;">--:--</span>
            </div>
        `;
        settingsItem.addEventListener('click', () => {
            this.showSettings();
        });
        sidebar.appendChild(settingsItem);
    }

    startClock() {
        const updateClock = () => {
            const now = new Date();
            const hours = String(now.getHours()).padStart(2, '0');
            const minutes = String(now.getMinutes()).padStart(2, '0');
            const clockElement = document.getElementById('sidebarClock');
            if (clockElement) {
                clockElement.textContent = `${hours}:${minutes}`;
            }
        };
        
        updateClock();
        setInterval(updateClock, 1000);
    }

    async loadPluginAssets() {
        for (const plugin of this.plugins) {
            if (!plugin.enabled) continue;

            try {
                // Load CSS
                if (plugin.css_file) {
                    const link = document.createElement('link');
                    link.rel = 'stylesheet';
                    link.href = `/plugins/${plugin.id}/static/css/${plugin.css_file}`;
                    document.head.appendChild(link);
                }

                // Load JS
                if (plugin.js_file) {
                    const script = document.createElement('script');
                    script.src = `/plugins/${plugin.id}/static/js/${plugin.js_file}`;
                    script.defer = true;
                    document.head.appendChild(script);
                }

                this.loadedPlugins.set(plugin.id, plugin);
                console.log(`✅ Loaded plugin: ${plugin.name}`);
            } catch (error) {
                console.error(`❌ Failed to load plugin ${plugin.name}:`, error);
            }
        }
    }

    activatePlugin(pluginId) {
        const plugin = this.plugins.find(p => p.id === pluginId);
        if (!plugin) return;

        // Deactivate all nav items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });

        // Activate this plugin
        const navItem = document.querySelector(`[data-plugin-id="${pluginId}"]`);
        if (navItem) {
            navItem.classList.add('active');
        }

        // Hide all views
        document.querySelectorAll('.view').forEach(view => {
            view.classList.remove('active');
        });

        // Call plugin's activate function
        if (window[`activate_${pluginId}`]) {
            window[`activate_${pluginId}`]();
        } else {
            // Default: show plugin view
            this.showPluginView(pluginId, plugin);
        }
    }

    showPluginView(pluginId, plugin) {
        // Show plugin view or create placeholder
        let pluginView = document.getElementById(`${pluginId}View`);
        if (!pluginView) {
            pluginView = document.createElement('div');
            pluginView.id = `${pluginId}View`;
            pluginView.className = 'view plugin-view';
            pluginView.innerHTML = `
                <div style="padding: 2rem; max-width: 1200px; margin: 0 auto;">
                    <h1 style="font-size: 32px; font-weight: 800; margin-bottom: 1rem;">${plugin.icon} ${plugin.name}</h1>
                    <p style="color: #71717a; font-size: 16px; margin-bottom: 2rem;">${plugin.description || 'Plugin šiuo metu tuščias. Redaguokite failą plugins/${pluginId}/static/js/main.js'}</p>
                    <div style="background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%); border-radius: 16px; padding: 2rem; border: 2px solid #fbbf24;">
                        <h3 style="font-size: 20px; font-weight: 700; margin-bottom: 1rem;">🚀 Pradėkite kūrimą</h3>
                        <p style="color: #78716c; margin-bottom: 0.5rem;">Redaguokite šiuos failus:</p>
                        <ul style="color: #78716c; margin-left: 1.5rem;">
                            <li><code>plugins/${pluginId}/static/js/main.js</code> - JavaScript funkcionalumas</li>
                            <li><code>plugins/${pluginId}/static/css/style.css</code> - Stiliai</li>
                            <li><code>plugins/${pluginId}/routes.py</code> - Backend API</li>
                        </ul>
                    </div>
                </div>
            `;
            document.querySelector('.app-main').appendChild(pluginView);
        }
        
        pluginView.classList.add('active');
    }

    showSettings() {
        // Deactivate all nav items
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });

        // Activate settings
        document.querySelector('.nav-item-settings').classList.add('active');

        // Hide all views
        document.querySelectorAll('.view').forEach(view => {
            view.classList.remove('active');
        });

        // Show settings view
        let settingsView = document.getElementById('settingsView');
        if (!settingsView) {
            settingsView = document.createElement('div');
            settingsView.id = 'settingsView';
            settingsView.className = 'view';
            document.querySelector('.app-main').appendChild(settingsView);
        }

        this.renderSettings(settingsView);
        settingsView.classList.add('active');
    }

    // Update the renderSettings function in plugin-loader.js to include theme toggle

renderSettings(container) {
    const currentTheme = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
    
    container.innerHTML = `
        <div class="settings-container" style="padding: 2rem; max-width: 1200px; margin: 0 auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2rem;">
                <h1 style="font-size: 32px; font-weight: 800;">⚙️ Nustatymai</h1>
                <button id="addPluginBtn" class="btn-primary" style="width: auto; padding: 14px 28px;">
                    <svg width="18" height="18" fill="currentColor" viewBox="0 0 16 16" style="margin-right: 8px; vertical-align: middle;">
                        <path d="M8 4a.5.5 0 0 1 .5.5v3h3a.5.5 0 0 1 0 1h-3v3a.5.5 0 0 1-1 0v-3h-3a.5.5 0 0 1 0-1h3v-3A.5.5 0 0 1 8 4z"/>
                    </svg>
                    Pridėti Plugin'ą
                </button>
            </div>

            <!-- Theme Toggle -->
            <div style="background: var(--bg-secondary); border-radius: 20px; padding: 2rem; margin-bottom: 2rem; border: 1px solid var(--border-color); box-shadow: var(--shadow-md);">
                <h2 style="font-size: 24px; font-weight: 800; margin-bottom: 1.5rem;">🎨 Išvaizda</h2>
                <div class="theme-toggle" style="cursor: pointer; display: inline-flex;" onclick="window.toggleTheme(); setTimeout(() => window.pluginLoader.showSettings(), 100)">
                    <span class="theme-toggle-label">🌓 Tema:</span>
                    <div class="theme-switch ${currentTheme === 'dark' ? 'active' : ''}">
                        <div class="theme-switch-handle"></div>
                    </div>
                    <span class="theme-toggle-label">${currentTheme === 'dark' ? 'Tamsi' : 'Šviesi'}</span>
                </div>
            </div>

            <!-- Plugins Section -->
            <div style="margin-bottom: 1.5rem;">
                <h2 style="font-size: 24px; font-weight: 800;">📦 Plugin'ai</h2>
            </div>

            <div id="pluginsList" class="plugins-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(350px, 1fr)); gap: 1.5rem;">
                ${this.renderPluginCards()}
            </div>
        </div>
    `;

    // Add event listener for add plugin button
    document.getElementById('addPluginBtn').addEventListener('click', () => {
        this.showAddPluginModal();
    });

    // Add event listeners for plugin cards
    this.attachPluginCardListeners();
	// Icon edit
document.querySelectorAll('.plugin-icon-input').forEach(input => {
    input.addEventListener('change', async (e) => {
        const pluginId = e.target.dataset.pluginId;
        const newIcon = e.target.value.trim();
        if (newIcon) {
            await this.updatePluginIcon(pluginId, newIcon);
        }
    });
});
}

    renderPluginCards() {
        return this.plugins.map(plugin => `
            <div class="plugin-card" data-plugin-id="${plugin.id}" style="
                background: white;
                border-radius: 20px;
                padding: 1.75rem;
                border: 2px solid ${plugin.enabled ? '#10b981' : '#e4e4e7'};
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
                transition: all 0.3s;
            ">
                <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
    <input type="text" class="plugin-icon-input" data-plugin-id="${plugin.id}" value="${plugin.icon}" 
        style="font-size: 48px; width: 80px; height: 80px; text-align: center; border: 2px solid #e4e4e7; border-radius: 12px; background: transparent; cursor: pointer;"
        maxlength="2" />
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="toggle-plugin-btn" data-plugin-id="${plugin.id}" style="
                            padding: 8px 16px;
                            font-size: 13px;
                            font-weight: 700;
                            background: ${plugin.enabled ? '#10b981' : '#6b7280'};
                            color: white;
                            border: none;
                            border-radius: 8px;
                            cursor: pointer;
                        ">
                            ${plugin.enabled ? '✓ Aktyvus' : '○ Neaktyvus'}
                        </button>
                        <button class="delete-plugin-btn" data-plugin-id="${plugin.id}" style="
                            padding: 8px 12px;
                            font-size: 13px;
                            font-weight: 700;
                            background: #ef4444;
                            color: white;
                            border: none;
                            border-radius: 8px;
                            cursor: pointer;
                        ">
                            🗑️
                        </button>
                    </div>
                </div>

                <h3 style="font-size: 22px; font-weight: 800; margin-bottom: 0.5rem;">${plugin.name}</h3>
                <p style="color: #71717a; font-size: 14px; margin-bottom: 1rem; line-height: 1.6;">
                    ${plugin.description || 'Nėra aprašymo'}
                </p>

                <div style="display: flex; gap: 1rem; font-size: 13px; color: #a1a1aa; margin-bottom: 1rem;">
                    <span>📦 v${plugin.version}</span>
                    <span>📋 Order: ${plugin.order}</span>
                </div>

                <div style="margin-bottom: 1rem;">
                    <label style="display: flex; align-items: center; gap: 0.5rem; cursor: pointer;">
                        <input type="checkbox" class="show-in-sidebar-checkbox" data-plugin-id="${plugin.id}" 
                            ${plugin.show_in_sidebar !== false ? 'checked' : ''}
                            style="width: 18px; height: 18px; cursor: pointer;">
                        <span style="font-size: 14px; font-weight: 600; color: #52525b;">Rodyti sidebar</span>
                    </label>
                </div>

                <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    ${plugin.routes && plugin.routes.length > 0 ? `
                        <span style="padding: 4px 10px; background: #fef3c7; color: #92400e; border-radius: 6px; font-size: 12px; font-weight: 600;">
                            ${plugin.routes.length} route${plugin.routes.length > 1 ? 's' : ''}
                        </span>
                    ` : ''}
                    ${plugin.css_file ? `
                        <span style="padding: 4px 10px; background: #dbeafe; color: #1e40af; border-radius: 6px; font-size: 12px; font-weight: 600;">
                            CSS
                        </span>
                    ` : ''}
                    ${plugin.js_file ? `
                        <span style="padding: 4px 10px; background: #fce7f3; color: #9f1239; border-radius: 6px; font-size: 12px; font-weight: 600;">
                            JS
                        </span>
                    ` : ''}
                </div>
            </div>
        `).join('');
    }

    attachPluginCardListeners() {
        // Toggle plugin
        document.querySelectorAll('.toggle-plugin-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const pluginId = e.target.dataset.pluginId;
                await this.togglePlugin(pluginId);
            });
        });

        // Delete plugin
        document.querySelectorAll('.delete-plugin-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const pluginId = e.target.dataset.pluginId;
                if (confirm('Ar tikrai norite ištrinti šį plugin\'ą?')) {
                    await this.deletePlugin(pluginId);
                }
            });
        });

        // Show in sidebar checkbox
        document.querySelectorAll('.show-in-sidebar-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', async (e) => {
                const pluginId = e.target.dataset.pluginId;
                await this.toggleSidebarVisibility(pluginId, e.target.checked);
            });
        });
    }

    async togglePlugin(pluginId) {
        try {
            const response = await fetch(`/api/plugins/${pluginId}/toggle`, {
                method: 'POST'
            });
            const data = await response.json();

            if (data.ok) {
                await this.loadPluginList();
                this.generateSidebar();
                
                const settingsView = document.getElementById('settingsView');
                if (settingsView) {
                    this.renderSettings(settingsView);
                }

                if (window.showNotification) {
                    window.showNotification('Plugin būsena pakeista!', 'success');
                }
            }
        } catch (error) {
            console.error('Toggle plugin error:', error);
            if (window.showNotification) {
                window.showNotification('Klaida keičiant plugin būseną', 'error');
            }
        }
    }

    async toggleSidebarVisibility(pluginId, showInSidebar) {
        try {
            const response = await fetch(`/api/plugins/${pluginId}/sidebar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ show_in_sidebar: showInSidebar })
            });
            const data = await response.json();

            if (data.ok) {
                await this.loadPluginList();
                this.generateSidebar();
                
                if (window.showNotification) {
                    window.showNotification(showInSidebar ? 'Plugin rodomas sidebar' : 'Plugin paslėptas iš sidebar', 'success');
                }
            }
        } catch (error) {
            console.error('Toggle sidebar visibility error:', error);
            if (window.showNotification) {
                window.showNotification('Klaida keičiant sidebar matomumą', 'error');
            }
        }
    }

    async deletePlugin(pluginId) {
        try {
            const response = await fetch(`/api/plugins/${pluginId}`, {
                method: 'DELETE'
            });
            const data = await response.json();

            if (data.ok) {
                await this.loadPluginList();
                this.generateSidebar();
                
                const settingsView = document.getElementById('settingsView');
                if (settingsView) {
                    this.renderSettings(settingsView);
                }

                if (window.showNotification) {
                    window.showNotification('Plugin ištrintas!', 'success');
                }
            }
        } catch (error) {
            console.error('Delete plugin error:', error);
            if (window.showNotification) {
                window.showNotification('Klaida trinant plugin\'ą', 'error');
            }
        }
    }
	
	async updatePluginIcon(pluginId, newIcon) {
    try {
        const response = await fetch(`/api/plugins/${pluginId}/icon`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ icon: newIcon })
        });
        const data = await response.json();

        if (data.ok) {
            await this.loadPluginList();
            this.generateSidebar();
            
            if (window.showNotification) {
                window.showNotification('Plugin ikona pakeista!', 'success');
            }
        }
    } catch (error) {
        console.error('Update icon error:', error);
        if (window.showNotification) {
            window.showNotification('Klaida keičiant ikoną', 'error');
        }
    }
}

    showAddPluginModal() {
        const modal = document.createElement('div');
        modal.className = 'modal-container';
        modal.innerHTML = `
            <div class="modal-content" style="max-width: 600px;">
                <h2 style="font-size: 28px; font-weight: 800; margin-bottom: 2rem; text-align: center;">
                    ➕ Pridėti Plugin'ą
                </h2>

                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase;">
                        Plugin ID
                    </label>
                    <input type="text" id="newPluginId" placeholder="pvz. biuro_darbuotojai" 
                        style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px; font-weight: 500;" />
                </div>

                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase;">
                        Pavadinimas
                    </label>
                    <input type="text" id="newPluginName" placeholder="pvz. Biuro darbuotojai" 
                        style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px; font-weight: 500;" />
                </div>

                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase;">
                        Ikona (Emoji)
                    </label>
                    <input type="text" id="newPluginIcon" placeholder="pvz. 👥" 
                        style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px; font-weight: 500;" />
                </div>

                <div style="margin-bottom: 1.5rem;">
                    <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase;">
                        Aprašymas
                    </label>
                    <textarea id="newPluginDescription" placeholder="Plugin'o aprašymas..." 
                        style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px; font-weight: 500; min-height: 100px; resize: vertical;"></textarea>
                </div>

                <div style="margin-bottom: 1.5rem;">
                    <label style="display: flex; align-items: center; gap: 0.75rem; cursor: pointer;">
                        <input type="checkbox" id="newPluginShowInSidebar" checked
                            style="width: 20px; height: 20px; cursor: pointer;">
                        <span style="font-size: 15px; font-weight: 600; color: #18181b;">Rodyti plugin'ą sidebar</span>
                    </label>
                </div>

                <div class="modal-buttons" style="display: flex; gap: 1rem; margin-top: 2rem;">
                    <button class="btn-cancel" onclick="window.pluginLoader.closeModal()" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: white; color: #18181b; border: 2px solid #e4e4e7; border-radius: 12px; cursor: pointer;">
                        Atšaukti
                    </button>
                    <button id="createPluginBtn" class="btn-primary" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%); color: white; border: none; border-radius: 12px; cursor: pointer;">
                        Sukurti
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('createPluginBtn').addEventListener('click', () => {
            this.createPlugin();
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeModal();
            }
        });
    }

    async createPlugin() {
        const pluginData = {
            id: document.getElementById('newPluginId').value.trim(),
            name: document.getElementById('newPluginName').value.trim(),
            icon: document.getElementById('newPluginIcon').value.trim(),
            description: document.getElementById('newPluginDescription').value.trim(),
            show_in_sidebar: document.getElementById('newPluginShowInSidebar').checked
        };

        if (!pluginData.id || !pluginData.name || !pluginData.icon) {
            if (window.showNotification) {
                window.showNotification('Užpildykite visus privalomus laukus', 'error');
            } else {
                alert('Užpildykite visus privalomus laukus');
            }
            return;
        }

        try {
            const response = await fetch('/api/plugins/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(pluginData)
            });

            const data = await response.json();

            if (data.ok) {
                this.closeModal();
                await this.loadPluginList();
                this.generateSidebar();
                
                const settingsView = document.getElementById('settingsView');
                if (settingsView) {
                    this.renderSettings(settingsView);
                }

                if (window.showNotification) {
                    window.showNotification('Plugin sukurtas sėkmingai!', 'success');
                } else {
                    alert('Plugin sukurtas sėkmingai!');
                }
            } else {
                if (window.showNotification) {
                    window.showNotification(data.error || 'Klaida kuriant plugin\'ą', 'error');
                } else {
                    alert(data.error || 'Klaida kuriant plugin\'ą');
                }
            }
        } catch (error) {
            console.error('Create plugin error:', error);
            if (window.showNotification) {
                window.showNotification('Serverio klaida kuriant plugin\'ą', 'error');
            } else {
                alert('Serverio klaida kuriant plugin\'ą');
            }
        }
    }

    closeModal() {
        const modal = document.querySelector('.modal-container');
        if (modal) modal.remove();
    }
}

// Initialize plugin loader when page loads
window.pluginLoader = new PluginLoader();

// Wait for DOM to be ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.pluginLoader.init();
    });
} else {
    window.pluginLoader.init();
}