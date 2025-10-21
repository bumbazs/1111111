/**
 * Asset Update Plugin JavaScript - Isolated Version
 */

let assetStatusCheckInterval = null;

// Plugin activation function
window.activate_asset_update = function() {
    console.log('Activating Asset Update...');
    
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Show this plugin's view
    let view = document.getElementById('assetUpdatePluginView');
    if (!view) {
        view = document.createElement('div');
        view.id = 'assetUpdatePluginView';
        view.className = 'view plugin-view';
        view.innerHTML = `
            <div class="asset-update-plugin-container">
                <h1 class="asset-update-plugin-title">🔄 Assetų atnaujinimas</h1>
                
                <!-- Status Section -->
                <div id="assetStatusSection" class="asset-status-section">
                    <div class="asset-loading-spinner">
                        <div class="asset-spinner"></div>
                        <p>Kraunama informacija...</p>
                    </div>
                </div>
                
                <!-- Progress Section -->
                <div id="assetProgressSection" class="asset-progress-section" style="display: none;">
                    <div class="asset-progress-container">
                        <div class="asset-progress-bar">
                            <div id="assetProgressFill" class="asset-progress-fill" style="width: 0%;"></div>
                        </div>
                        <div id="assetProgressText" class="asset-progress-text">Laukiama...</div>
                    </div>
                </div>
                
                <!-- Action Buttons -->
                <div id="assetActionButtons" class="asset-action-buttons" style="display: none;">
                    <button id="updateVaistinesBtn" class="asset-update-btn asset-vaistines-btn">
                        <svg width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
                            <path d="M2.5 3A1.5 1.5 0 0 0 1 4.5v.793c.026.009.051.02.076.032L7.674 8.51c.206.1.446.1.652 0l6.598-3.185A.755.755 0 0 1 15 5.293V4.5A1.5 1.5 0 0 0 13.5 3h-11Z"/>
                            <path d="M15 6.954 8.978 9.86a2.25 2.25 0 0 1-1.956 0L1 6.954V11.5A1.5 1.5 0 0 0 2.5 13h11a1.5 1.5 0 0 0 1.5-1.5V6.954Z"/>
                        </svg>
                        Atnaujinti vaistinių assetus
                    </button>
                    
                    <button id="updateBiurasBtn" class="asset-update-btn asset-biuras-btn">
                        <svg width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
                            <path d="M2.97 1.35A1 1 0 0 1 3.73 1h8.54a1 1 0 0 1 .76.35l2.609 3.044A1.5 1.5 0 0 1 16 5.37v.255a2.375 2.375 0 0 1-4.25 1.458A2.371 2.371 0 0 1 9.875 8 2.37 2.37 0 0 1 8 7.083 2.37 2.37 0 0 1 6.125 8a2.37 2.37 0 0 1-1.875-.917A2.375 2.375 0 0 1 0 5.625V5.37a1.5 1.5 0 0 1 .361-.976l2.61-3.045z"/>
                            <path d="M13 7.5a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0zM6.5 9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-3 1.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"/>
                        </svg>
                        Atnaujinti biuro assetus
                    </button>
                    
                    <button id="updateBothBtn" class="asset-update-btn asset-both-btn">
                        <svg width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
                            <path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/>
                            <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/>
                        </svg>
                        Atnaujinti abu assetus
                    </button>
                </div>
            </div>
        `;
        document.querySelector('.app-main').appendChild(view);
        
        setupAssetEventListeners();
    }
    
    view.classList.add('active');
    
    setTimeout(() => {
        loadAssetStatus();
    }, 100);
};

function setupAssetEventListeners() {
    const updateVaistinesBtn = document.getElementById('updateVaistinesBtn');
    const updateBiurasBtn = document.getElementById('updateBiurasBtn');
    const updateBothBtn = document.getElementById('updateBothBtn');
    
    if (updateVaistinesBtn) {
        updateVaistinesBtn.addEventListener('click', () => {
            startAssetUpdate('vaistines');
        });
    }
    
    if (updateBiurasBtn) {
        updateBiurasBtn.addEventListener('click', () => {
            startAssetUpdate('biuras');
        });
    }
    
    if (updateBothBtn) {
        updateBothBtn.addEventListener('click', () => {
            startAssetUpdate('both');
        });
    }
}

async function loadAssetStatus() {
    const assetView = document.getElementById('assetUpdatePluginView');
    if (!assetView || !assetView.classList.contains('active')) {
        console.log('Asset Update view not active, skipping status load');
        return;
    }
    
    try {
        const response = await fetch('/api/asset-update/status');
        const data = await response.json();
        
        if (data.ok) {
            displayAssetStatus(data);
            
            if (data.progress.status === 'running') {
                showAssetProgressSection();
                startAssetStatusPolling();
            } else {
                showAssetActionButtons();
            }
        } else {
            showAssetError('Nepavyko užkrauti būsenos: ' + data.error);
        }
    } catch (error) {
        console.error('Asset status load error:', error);
        showAssetError('Serverio klaida užkraunant būseną');
    }
}

function displayAssetStatus(data) {
    const statusSection = document.getElementById('assetStatusSection');
    
    if (!statusSection) {
        console.warn('assetStatusSection not found - Asset Update view not active');
        return;
    }
    
    const lastUpdated = data.last_updated;
    
    let vaistinesStatus = 'Failas nerastas';
    let biurasStatus = 'Failas nerastas';
    
    if (lastUpdated.vaistines) {
        const date = new Date(lastUpdated.vaistines);
        vaistinesStatus = formatAssetDateTime(date);
    }
    
    if (lastUpdated.biuras) {
        const date = new Date(lastUpdated.biuras);
        biurasStatus = formatAssetDateTime(date);
    }
    
    statusSection.innerHTML = `
        <div class="asset-status-grid">
            <div class="asset-status-card">
                <div class="asset-status-icon">🏥</div>
                <div class="asset-status-info">
                    <h3>Vaistinių assetai</h3>
                    <p class="asset-status-time">${vaistinesStatus}</p>
                    <span class="asset-status-file">vaistines.xlsx</span>
                </div>
            </div>
            
            <div class="asset-status-card">
                <div class="asset-status-icon">🏢</div>
                <div class="asset-status-info">
                    <h3>Biuro assetai</h3>
                    <p class="asset-status-time">${biurasStatus}</p>
                    <span class="asset-status-file">biuras.xlsx</span>
                </div>
            </div>
        </div>
    `;
}

function formatAssetDateTime(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) return 'Ką tik atnaujinta';
    if (diffMins < 60) return `Prieš ${diffMins} min.`;
    if (diffHours < 24) return `Prieš ${diffHours} val.`;
    if (diffDays < 7) return `Prieš ${diffDays} d.`;
    
    return date.toLocaleDateString('lt-LT') + ' ' + date.toLocaleTimeString('lt-LT', {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function showAssetActionButtons() {
    const actionButtons = document.getElementById('assetActionButtons');
    const progressSection = document.getElementById('assetProgressSection');
    
    if (actionButtons) actionButtons.style.display = 'grid';
    if (progressSection) progressSection.style.display = 'none';
}

function showAssetProgressSection() {
    const actionButtons = document.getElementById('assetActionButtons');
    const progressSection = document.getElementById('assetProgressSection');
    
    if (actionButtons) actionButtons.style.display = 'none';
    if (progressSection) progressSection.style.display = 'block';
}

async function startAssetUpdate(type) {
    try {
        const response = await fetch('/api/asset-update/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: type })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            showAssetProgressSection();
            startAssetStatusPolling();
            
            if (window.showNotification) {
                window.showNotification('Assetų atnaujinimas pradėtas!', 'info');
            }
        } else {
            if (window.showNotification) {
                window.showNotification('Klaida: ' + data.error, 'error');
            }
        }
    } catch (error) {
        console.error('Start asset update error:', error);
        if (window.showNotification) {
            window.showNotification('Serverio klaida pradedant atnaujinimą', 'error');
        }
    }
}

function startAssetStatusPolling() {
    if (assetStatusCheckInterval) {
        clearInterval(assetStatusCheckInterval);
    }
    
    assetStatusCheckInterval = setInterval(async () => {
        const assetView = document.getElementById('assetUpdatePluginView');
        if (!assetView || !assetView.classList.contains('active')) {
            console.log('Asset Update view no longer active, stopping polling');
            clearInterval(assetStatusCheckInterval);
            assetStatusCheckInterval = null;
            return;
        }
        
        try {
            const response = await fetch('/api/asset-update/status');
            const data = await response.json();
            
            if (data.ok) {
                updateAssetProgress(data.progress);
                
                if (data.progress.status === 'completed') {
                    clearInterval(assetStatusCheckInterval);
                    assetStatusCheckInterval = null;
                    showAssetCompletionDialog();
                } else if (data.progress.status === 'error') {
                    clearInterval(assetStatusCheckInterval);
                    assetStatusCheckInterval = null;
                    showAssetError('Klaida atnaujinant: ' + data.progress.error);
                    showAssetActionButtons();
                }
                
                displayAssetStatus(data);
            }
        } catch (error) {
            console.error('Asset status polling error:', error);
        }
    }, 1000);
}

function updateAssetProgress(progress) {
    const progressFill = document.getElementById('assetProgressFill');
    const progressText = document.getElementById('assetProgressText');
    
    if (progressFill && progressText) {
        progressFill.style.width = progress.progress + '%';
        progressText.textContent = progress.message || 'Vykdoma...';
    }
}

function showAssetCompletionDialog() {
    const confirmed = confirm(
        'Assetai atnaujinti sėkmingai!\n\n' +
        'Reikalingas Python perkrovimas, ar sutinkate tą padaryti dabar?'
    );
    
    if (confirmed) {
        restartAssetApplication();
    } else {
        showAssetActionButtons();
        if (window.showNotification) {
            window.showNotification('Assetai atnaujinti! Nepamirškite perkrauti aplikaciją.', 'success');
        }
    }
}

async function restartAssetApplication() {
    try {
        if (window.showNotification) {
            window.showNotification('Perkraunama aplikacija...', 'info');
        }
        
        await fetch('/api/asset-update/restart-app', {
            method: 'POST'
        });
        
        setTimeout(() => {
            window.location.reload();
        }, 3000);
        
    } catch (error) {
        console.error('Asset restart error:', error);
        if (window.showNotification) {
            window.showNotification('Klaida perkraunant aplikaciją', 'error');
        }
    }
}

function showAssetError(message) {
    const statusSection = document.getElementById('assetStatusSection');
    if (!statusSection) {
        console.error('Cannot show asset error - statusSection not found');
        return;
    }
    
    statusSection.innerHTML = `
        <div class="asset-error-state">
            <svg width="64" height="64" fill="currentColor" viewBox="0 0 16 16" style="color: #ef4444; margin-bottom: 1rem;">
                <path d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>
            </svg>
            <h3>Klaida</h3>
            <p>${message}</p>
            <button class="asset-btn-retry" onclick="window.activate_asset_update()">
                Bandyti dar kartą
            </button>
        </div>
    `;
}

// Cleanup when switching views or unloading
window.addEventListener('beforeunload', () => {
    if (assetStatusCheckInterval) {
        clearInterval(assetStatusCheckInterval);
        assetStatusCheckInterval = null;
    }
});

document.addEventListener('click', (e) => {
    if (e.target.classList.contains('nav-item') && e.target.dataset.pluginId !== 'asset_update') {
        if (assetStatusCheckInterval) {
            clearInterval(assetStatusCheckInterval);
            assetStatusCheckInterval = null;
            console.log('Stopped asset update polling due to view change');
        }
    }
});

console.log('Asset Update plugin loaded');