// State
let currentSessionId = null;
let statusPollInterval = null;
let graphUpdateInterval = null;
let graphData = {};
let computerMapping = {};
let currentPharmacyInfo = null;
let allComputers = [];
const MAX_GRAPH_POINTS = 60;
const COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'];
window.showNotification = showNotification;

// DOM Elements
const searchView = document.getElementById('searchView');
const dashboardView = document.getElementById('dashboardView');
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const errorMessage = document.getElementById('errorMessage');
const newSearchBtn = document.getElementById('newSearchBtn');
const pharmacyTitle = document.getElementById('pharmacyTitle');
const pharmacyInfoSection = document.getElementById('pharmacyInfoSection');
const computerCards = document.getElementById('computerCards');
const printerCard = document.getElementById('printerCard');
const pingCanvas = document.getElementById('pingCanvas');
const graphLegend = document.getElementById('graphLegend');

// Pakeiskite handleNavigation ir handleMainClick funkcijas main.js faile:

// Navigation - PATAISYTA VERSIJA
const navItems = document.querySelectorAll('.nav-item-core');
navItems.forEach((item, index) => {
    item.addEventListener('click', () => handleNavigation(index));
});

function handleNavigation(index) {
    const coreItems = document.querySelectorAll('.nav-item-core');
    
    // Remove active from ALL nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Add active to clicked core item
    if (coreItems[index]) {
        coreItems[index].classList.add('active');
    }
    
    switch(index) {
        case 0: // Pagrindinis
            if (currentSessionId) {
                showView('dashboard');
            } else {
                showView('search');
            }
            break;
        case 1: // IP ruožas
            showIPCalcModal();
            break;
        case 2: // Kamerų slaptažodžiai
            showCameraModal();
            break;
        default:
            if (window.showNotification) {
                window.showNotification('Funkcionalumas dar neparuoštas', 'info');
            }
    }
}

function showView(viewName) {
    // Hide ALL views including settings and plugin views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Close any open modals
    document.querySelectorAll('.modal-container').forEach(m => m.remove());
    
    if (viewName === 'search') {
        searchView.classList.add('active');
    } else if (viewName === 'dashboard') {
        dashboardView.classList.add('active');
    }
}

// Pridėkite šias funkcijas į main.js failą (po showView funkcijos)

// IP Calculator Modal
function showIPCalcModal() {
    const content = `
        <div style="margin-bottom: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #71717a; margin-bottom: 0.5rem; text-transform: uppercase;">
                Vartų IP adresas
            </label>
            <input type="text" id="gatewayIP" placeholder="pvz. 192.168.1.1" style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px;" />
        </div>
        <div style="margin-bottom: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #71717a; margin-bottom: 0.5rem; text-transform: uppercase;">
                Potinklio kaukė
            </label>
            <input type="text" id="subnetMask" placeholder="pvz. 255.255.255.0" style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px;" />
        </div>
        <div id="ipResult" style="display: none; padding: 1.5rem; background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%); border-radius: 12px; border: 2px solid #10b981; margin-top: 1.5rem;">
            <h3 style="font-size: 18px; font-weight: 800; margin-bottom: 0.75rem; color: #065f46;">✅ Rezultatas</h3>
            <p style="font-size: 15px; font-weight: 600; color: #047857; margin-bottom: 0.5rem;">Naudojamas IP ruožas:</p>
            <p id="ipRangeText" style="font-size: 20px; font-weight: 800; color: #065f46;"></p>
        </div>
        <div style="display: flex; gap: 1rem; margin-top: 2rem;">
            <button onclick="closeModal()" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: white; color: #18181b; border: 2px solid #e4e4e7; border-radius: 12px; cursor: pointer;">
                Atšaukti
            </button>
            <button onclick="calculateIPRange()" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%); color: white; border: none; border-radius: 12px; cursor: pointer;">
                Skaičiuoti
            </button>
        </div>
    `;
    
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.innerHTML = `<div class="modal-content" style="max-width: 600px;"><h2 style="font-size: 28px; font-weight: 800; margin-bottom: 2rem; text-align: center;">🌐 IP ruožo skaičiuoklė</h2>${content}</div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.body.appendChild(modal);
}

function calculateIPRange() {
    const gateway = document.getElementById('gatewayIP').value.trim();
    const subnetMask = document.getElementById('subnetMask').value.trim();
    
    if (!gateway || !subnetMask) {
        showNotification('Prašome įvesti vartų IP ir potinklio kaukę', 'error');
        return;
    }
    
    try {
        const gatewayParts = gateway.split('.').map(Number);
        const maskParts = subnetMask.split('.').map(Number);
        
        if (gatewayParts.length !== 4 || maskParts.length !== 4) throw new Error('Invalid IP');
        
        const networkAddress = gatewayParts.map((g, i) => g & maskParts[i]);
        const broadcastAddress = networkAddress.map((n, i) => n | (~maskParts[i] & 255));
        
        networkAddress[3] += 1;
        broadcastAddress[3] -= 1;
        
        const startIP = networkAddress.join('.');
        const endIP = broadcastAddress.join('.');
        
        document.getElementById('ipResult').style.display = 'block';
        document.getElementById('ipRangeText').textContent = `${startIP} iki ${endIP}`;
        showNotification('IP ruožas apskaičiuotas!', 'success');
    } catch (error) {
        showNotification('Neteisingai įvesti IP adresai', 'error');
    }
}

// Camera Passwords Modal
function showCameraModal() {
    const content = `
        <div style="margin-bottom: 1.5rem; position: relative;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #71717a; margin-bottom: 0.5rem; text-transform: uppercase;">
                Kompiuterio pavadinimas
            </label>
            <input type="text" id="cameraHostname" placeholder="Pradėkite vesti..." autocomplete="off" style="width: 100%; padding: 14px 18px; font-size: 16px; border: 2px solid #e4e4e7; border-radius: 12px;" />
            <div id="suggestions" class="suggestions-list" style="display: none;"></div>
        </div>
        <div id="cameraResult" style="display: none; margin-top: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #71717a; margin-bottom: 0.5rem; text-transform: uppercase;">
                Rezultatai
            </label>
            <textarea id="cameraResultText" readonly style="width: 100%; padding: 14px 18px; font-size: 15px; border: 2px solid #e4e4e7; border-radius: 12px; min-height: 200px; background: #f4f4f5; font-family: monospace;"></textarea>
        </div>
        <div style="display: flex; gap: 1rem; margin-top: 2rem;">
            <button onclick="closeModal()" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: white; color: #18181b; border: 2px solid #e4e4e7; border-radius: 12px; cursor: pointer;">
                Atšaukti
            </button>
            <button onclick="searchCameraPasswords()" style="flex: 1; padding: 14px 24px; font-size: 16px; font-weight: 700; background: linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%); color: white; border: none; border-radius: 12px; cursor: pointer;">
                Ieškoti
            </button>
        </div>
    `;
    
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.innerHTML = `<div class="modal-content" style="max-width: 600px;"><h2 style="font-size: 28px; font-weight: 800; margin-bottom: 2rem; text-align: center;">📹 Kamerų slaptažodžiai</h2>${content}</div>`;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.body.appendChild(modal);
    
    // Setup autocomplete after modal is created
    setTimeout(() => {
        const input = document.getElementById('cameraHostname');
        const suggestionsDiv = document.getElementById('suggestions');
        
        input.addEventListener('input', (e) => {
            const value = e.target.value.trim();
            if (value.length >= 2 && allComputers.length > 0) {
                const filtered = allComputers.filter(h => 
                    (h.toUpperCase().includes('PAJAM') || h.toUpperCase().includes('VEDEJA')) && 
                    h.toLowerCase().includes(value.toLowerCase())
                ).slice(0, 5);
                
                if (filtered.length > 0) {
                    suggestionsDiv.innerHTML = filtered.map(h => 
                        `<div class="suggestion-item" onclick="selectCameraSuggestion('${h.replace(/'/g, "\\'")}')">${h}</div>`
                    ).join('');
                    suggestionsDiv.style.display = 'block';
                } else {
                    suggestionsDiv.style.display = 'none';
                }
            } else {
                suggestionsDiv.style.display = 'none';
            }
        });
    }, 100);
}

function selectCameraSuggestion(hostname) {
    document.getElementById('cameraHostname').value = hostname;
    document.getElementById('suggestions').style.display = 'none';
}

async function searchCameraPasswords() {
    const hostname = document.getElementById('cameraHostname').value.trim();
    if (!hostname) {
        showNotification('Įveskite kompiuterio pavadinimą', 'error');
        return;
    }
    
    const resultDiv = document.getElementById('cameraResult');
    const resultText = document.getElementById('cameraResultText');
    resultDiv.style.display = 'block';
    resultText.value = 'Kraunama...';
    
    try {
        const response = await fetch('/api/camera-passwords', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostname })
        });
        const data = await response.json();
        
        if (data.ok) {
            resultText.value = data.results || 'Nerasta kamerų slaptažodžių';
            showNotification(data.results.includes('KAMERA') ? 'Slaptažodžiai gauti!' : 'Kamerų nerasta', 
                            data.results.includes('KAMERA') ? 'success' : 'info');
        } else {
            resultText.value = 'KLAIDA:\n\n' + (data.error || 'Nepavyko gauti slaptažodžių');
            showNotification(data.error || 'Klaida', 'error');
        }
    } catch (error) {
        resultText.value = 'SERVERIO KLAIDA:\n\n' + error.message;
        showNotification('Serverio klaida', 'error');
    }
}

function closeModal() {
    const modal = document.querySelector('.modal-container');
    if (modal) modal.remove();
}

// Make functions available globally
window.showIPCalcModal = showIPCalcModal;
window.calculateIPRange = calculateIPRange;
window.showCameraModal = showCameraModal;
window.selectCameraSuggestion = selectCameraSuggestion;
window.searchCameraPasswords = searchCameraPasswords;
window.closeModal = closeModal;

// Main click handler - PATAISYTA VERSIJA
window.handleMainClick = function() {
    // Remove active from all nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Add active to main button (first core button)
    const mainBtn = document.querySelector('.nav-item-core');
    if (mainBtn) {
        mainBtn.classList.add('active');
    }
    
    // Hide all views including settings
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Remove any modals
    document.querySelectorAll('.modal-container').forEach(m => m.remove());
    
    // Show search or dashboard based on session
    if (currentSessionId) {
        dashboardView.classList.add('active');
    } else {
        searchView.classList.add('active');
    }
};

// Attach event listener after DOM loads - PATAISYTA VERSIJA
document.addEventListener('DOMContentLoaded', function() {
    const mainBtn = document.querySelector('.nav-item-core');
    if (mainBtn) {
        // Remove old listener if exists and add new one
        mainBtn.removeEventListener('click', handleMainClick);
        mainBtn.addEventListener('click', handleMainClick);
    }
});

// Office View
function showOfficeView() {
    const modal = createModal('👥 Biuro darbuotojai', `
        <p style="text-align: center; font-size: 16px; color: var(--text-secondary); margin: 2rem 0;">
            Funkcionalumas bus pridėtas vėliau
        </p>
    `, null, true);
}

// IP Calculator View
function showIPCalcView() {
    const content = `
        <div style="margin-bottom: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.08em;">
                Vartų IP adresas
            </label>
            <input type="text" id="gatewayIP" placeholder="pvz. 192.168.1.1" />
        </div>
        <div style="margin-bottom: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.08em;">
                Potinklio kaukė
            </label>
            <input type="text" id="subnetMask" placeholder="pvz. 255.255.255.0" />
        </div>
        <div id="ipResult" style="display: none; padding: 1.5rem; background: linear-gradient(135deg, #d1fae5 0%, #a7f3d0 100%); border-radius: 12px; border: 2px solid #10b981; margin-top: 1.5rem;">
            <h3 style="font-size: 18px; font-weight: 800; margin-bottom: 0.75rem; color: #065f46;">✅ Rezultatas</h3>
            <p style="font-size: 15px; font-weight: 600; color: #047857; margin-bottom: 0.5rem;">Naudojamas IP ruožas:</p>
            <p id="ipRangeText" style="font-size: 20px; font-weight: 800; color: #065f46;"></p>
        </div>
    `;
    
    const modal = createModal('🌐 IP ruožo skaičiuoklė', content, calculateIP);
}

function calculateIP() {
    const gateway = document.getElementById('gatewayIP').value.trim();
    const subnetMask = document.getElementById('subnetMask').value.trim();
    
    if (!gateway || !subnetMask) {
        showNotification('Prašome įvesti vartų IP ir potinklio kaukę', 'error');
        return;
    }
    
    try {
        const gatewayParts = gateway.split('.').map(Number);
        const maskParts = subnetMask.split('.').map(Number);
        
        if (gatewayParts.length !== 4 || maskParts.length !== 4) {
            throw new Error('Invalid IP');
        }
        
        const networkAddress = gatewayParts.map((g, i) => g & maskParts[i]);
        const broadcastAddress = networkAddress.map((n, i) => n | (~maskParts[i] & 255));
        
        networkAddress[3] += 1;
        broadcastAddress[3] -= 1;
        
        const startIP = networkAddress.join('.');
        const endIP = broadcastAddress.join('.');
        
        document.getElementById('ipResult').style.display = 'block';
        document.getElementById('ipRangeText').textContent = `${startIP} iki ${endIP}`;
        
        showNotification('IP ruožas apskaičiuotas!', 'success');
    } catch (error) {
        showNotification('Neteisingai įvesti IP adresai. Prašome patikrinti įvestį.', 'error');
    }
}

// Camera View
function showCameraView() {
    const content = `
        <div style="margin-bottom: 1.5rem; position: relative;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.08em;">
                Kompiuterio pavadinimas
            </label>
            <input type="text" id="cameraHostname" placeholder="Pradėkite vesti..." autocomplete="off" />
            <div id="suggestions" class="suggestions-list" style="display: none;"></div>
        </div>
        <div id="cameraResult" style="display: none; margin-top: 1.5rem;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.08em;">
                Rezultatai
            </label>
            <textarea id="cameraResultText" readonly style="background: #f4f4f5;"></textarea>
        </div>
    `;
    
    const modal = createModal('📹 Kamerų slaptažodžiai', content, searchCameraPasswords);
    
    // Setup autocomplete
    const input = document.getElementById('cameraHostname');
    const suggestionsDiv = document.getElementById('suggestions');
    
    input.addEventListener('input', (e) => {
        const value = e.target.value.trim();
        
        if (value.length >= 2 && allComputers.length > 0) {
            const filtered = allComputers
                .filter(hostname => 
                    (hostname.toUpperCase().includes('PAJAM') || hostname.toUpperCase().includes('VEDEJA')) &&
                    hostname.toLowerCase().includes(value.toLowerCase())
                )
                .slice(0, 5);
            
            if (filtered.length > 0) {
                suggestionsDiv.innerHTML = filtered
                    .map(h => `<div class="suggestion-item" onclick="selectSuggestion('${h}')">${h}</div>`)
                    .join('');
                suggestionsDiv.style.display = 'block';
            } else {
                suggestionsDiv.style.display = 'none';
            }
        } else {
            suggestionsDiv.style.display = 'none';
        }
    });
    
    input.addEventListener('focus', () => {
        if (input.value.length >= 2) {
            const event = new Event('input');
            input.dispatchEvent(event);
        }
    });
}

window.selectSuggestion = function(hostname) {
    document.getElementById('cameraHostname').value = hostname;
    document.getElementById('suggestions').style.display = 'none';
};

async function searchCameraPasswords() {
    const hostname = document.getElementById('cameraHostname').value.trim();
    
    if (!hostname) {
        showNotification('Įveskite kompiuterio pavadinimą', 'error');
        return;
    }
    
    showNotification('Ieškoma kamerų slaptažodžių...', 'info');
    
    try {
        const response = await fetch('/api/camera-passwords', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostname })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            document.getElementById('cameraResult').style.display = 'block';
            document.getElementById('cameraResultText').value = data.results || 'Nerasta kamerų slaptažodžių';
            showNotification('Slaptažodžiai gauti!', 'success');
        } else {
            showNotification(data.error || 'Klaida gaunant slaptažodžius', 'error');
        }
    } catch (error) {
        showNotification('Serverio klaida: ' + error.message, 'error');
    }
}

// Modal helper
function createModal(title, content, onSubmit, noButtons = false) {
    const existing = document.querySelector('.modal-container');
    if (existing) existing.remove();
    
    const modal = document.createElement('div');
    modal.className = 'modal-container';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>${title}</h2>
            ${content}
            ${!noButtons ? `
                <div class="modal-buttons">
                    <button class="btn-cancel" onclick="closeModal()">Atšaukti</button>
                    <button class="btn-primary" onclick="handleModalSubmit()">
                        ${title.includes('IP') ? 'Skaičiuoti' : 'Ieškoti'}
                    </button>
                </div>
            ` : `
                <div class="modal-buttons">
                    <button class="btn-primary" onclick="closeModal()" style="width: 100%;">Uždaryti</button>
                </div>
            `}
        </div>
    `;
    
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    
    document.body.appendChild(modal);
    
    window.handleModalSubmit = onSubmit;
    
    return modal;
}

window.closeModal = function() {
    const modal = document.querySelector('.modal-container');
    if (modal) modal.remove();
};

// Initialize particles
initParticles();

// Event Listeners
searchBtn.addEventListener('click', performSearch);
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') performSearch();
});
newSearchBtn.addEventListener('click', returnToSearch);

// Quick search functionality
const quickSearchInput = document.getElementById('quickSearchInput');
const quickSearchBtn = document.getElementById('quickSearchBtn');
const quickSearchSuggestions = document.getElementById('quickSearchSuggestions');

if (quickSearchInput) {
    quickSearchInput.addEventListener('input', (e) => {
        const value = e.target.value.trim().toUpperCase();
        
        if (value.length >= 1 && allComputers.length > 0) {
            // Extract pharmacy codes from computer names
            const pharmacyCodes = new Set();
            allComputers.forEach(hostname => {
                const match = hostname.match(/^F(\d+)[-_]/);
                if (match) {
                    pharmacyCodes.add('F' + match[1]);
                }
            });
            
            // Filter codes that match input
            const filtered = Array.from(pharmacyCodes)
                .filter(code => code.startsWith(value.startsWith('F') ? value : 'F' + value))
                .sort((a, b) => {
                    const numA = parseInt(a.substring(1));
                    const numB = parseInt(b.substring(1));
                    return numA - numB;
                })
                .slice(0, 8);
            
            if (filtered.length > 0) {
                quickSearchSuggestions.innerHTML = filtered
                    .map(code => `<div class="suggestion-item" onclick="selectQuickSuggestion('${code}')">${code}</div>`)
                    .join('');
                quickSearchSuggestions.style.display = 'block';
            } else {
                quickSearchSuggestions.style.display = 'none';
            }
        } else {
            quickSearchSuggestions.style.display = 'none';
        }
    });
    
    quickSearchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performQuickSearch();
        }
    });
    
    // Close suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (e.target !== quickSearchInput && e.target.parentElement !== quickSearchSuggestions) {
            quickSearchSuggestions.style.display = 'none';
        }
    });
}

if (quickSearchBtn) {
    quickSearchBtn.addEventListener('click', performQuickSearch);
}

window.selectQuickSuggestion = function(code) {
    quickSearchInput.value = code;
    quickSearchSuggestions.style.display = 'none';
};

async function performQuickSearch() {
    const query = quickSearchInput.value.trim();
    
    if (!query) {
        showNotification('Įrašykite vaistinės kodą', 'error');
        return;
    }
    
    // Stop current monitoring
    if (currentSessionId) {
        try {
            await fetch(`/api/cleanup/${currentSessionId}`, {
                method: 'POST'
            });
        } catch (error) {
            console.error('Cleanup error:', error);
        }
        
        stopStatusPolling();
        stopGraphUpdates();
    }
    
    // Clear current data
    computerCards.innerHTML = '';
    printerCard.innerHTML = '';
    pharmacyInfoSection.innerHTML = '';
    graphData = {};
    
    // Show loading notification
    showNotification('Skenuojama...', 'info');
    quickSearchBtn.disabled = true;
    quickSearchBtn.innerHTML = `
        <div style="width: 16px; height: 16px; border: 2px solid rgba(255,255,255,0.3); border-top-color: white; border-radius: 50%; animation: spin 0.8s linear infinite;"></div>
        Skenuojama...
    `;
    
    try {
        const response = await fetch('/api/search', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({query: query})
        });
        
        const data = await response.json();
        
        if (!data.ok) {
            showNotification(data.error || 'Klaida atliekant paiešką', 'error');
            quickSearchBtn.disabled = false;
            quickSearchBtn.innerHTML = `
                <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                    <path fill-rule="evenodd" d="M1 8a.5.5 0 0 1 .5-.5h11.793l-3.147-3.146a.5.5 0 0 1 .708-.708l4 4a.5.5 0 0 1 0 .708l-4 4a.5.5 0 0 1-.708-.708L13.293 8.5H1.5A.5.5 0 0 1 1 8z"/>
                </svg>
                Greitas skenavimas
            `;
            return;
        }
        
        currentSessionId = data.session_id;
        currentPharmacyInfo = data.pharmacy_info;
        
        // Store the original search query
        const searchQuery = query.toUpperCase();
        const displayCode = searchQuery.startsWith('F') ? searchQuery : 'F' + searchQuery;
        
        // Override pharmacy_code with user input
        data.pharmacy_info.pharmacy_code = displayCode;
        
        // Update dashboard
        pharmacyTitle.textContent = `Vaistinės "${displayCode}" informacija:`;
        
        // Save computer mapping
        computerMapping = {};
        data.computers.forEach(comp => {
            computerMapping[comp.ip] = {
                hostname: comp.hostname,
                shortName: getShortHostname(comp.hostname),
                fullData: comp
            };
        });
        
        createPharmacyInfoSection(data.pharmacy_info);
        createComputerCards(data.computers);
        createPrinterCard(data.computers);
        initializeGraph(data.computers);
        startStatusPolling();
        startGraphUpdates();
        
        // Clear input
        quickSearchInput.value = '';
        quickSearchSuggestions.style.display = 'none';
        
        showNotification('✅ Skenavimas atliktas', 'success');
        
    } catch (error) {
        console.error('Quick search error:', error);
        showNotification('Serverio klaida', 'error');
    } finally {
        quickSearchBtn.disabled = false;
        quickSearchBtn.innerHTML = `
            <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                <path fill-rule="evenodd" d="M1 8a.5.5 0 0 1 .5-.5h11.793l-3.147-3.146a.5.5 0 0 1 .708-.708l4 4a.5.5 0 0 1 0 .708l-4 4a.5.5 0 0 1-.708-.708L13.293 8.5H1.5A.5.5 0 0 1 1 8z"/>
            </svg>
            Greitas skenavimas
        `;
    }
}

window.performQuickSearch = performQuickSearch;

// Auto-focus search input when clicking on background
document.addEventListener('click', (e) => {
    const searchView = document.getElementById('searchView');
    const searchInput = document.getElementById('searchInput');
    
    if (!searchView || !searchView.classList.contains('active') || !searchInput) {
        return;
    }
    
    // Check if clicked on search view background (not buttons, inputs, etc)
    const clickedElement = e.target;
    const isSearchView = clickedElement === searchView || clickedElement.classList.contains('search-card');
    const isInput = clickedElement === searchInput;
    const isButton = clickedElement.tagName === 'BUTTON';
    
    if (isSearchView && !isInput && !isButton) {
        searchInput.focus();
    }
});

// Load all computers on startup
loadAllComputers();

async function loadAllComputers() {
    try {
        const response = await fetch('/api/computers');
        const data = await response.json();
        if (data.ok) {
            allComputers = data.computers;
        }
    } catch (error) {
        console.error('Failed to load computers:', error);
    }
}

// Particles Background
function initParticles() {
    const canvas = document.getElementById('particles-canvas');
    const ctx = canvas.getContext('2d');
    
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    const particles = [];
    const particleCount = 30;
    
    class Particle {
        constructor() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            this.size = Math.random() * 30 + 10;
            this.speedX = Math.random() * 0.5 - 0.25;
            this.speedY = Math.random() * 0.5 - 0.25;
            this.opacity = Math.random() * 0.3 + 0.1;
        }
        
        update() {
            this.x += this.speedX;
            this.y += this.speedY;
            
            if (this.x > canvas.width) this.x = 0;
            if (this.x < 0) this.x = canvas.width;
            if (this.y > canvas.height) this.y = 0;
            if (this.y < 0) this.y = canvas.height;
        }
        
        draw() {
            ctx.fillStyle = `rgba(251, 191, 36, ${this.opacity})`;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    
    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(particle => {
            particle.update();
            particle.draw();
        });
        requestAnimationFrame(animate);
    }
    
    animate();
    
    window.addEventListener('resize', () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    });
}

// Search Function
async function performSearch() {
    const query = searchInput.value.trim();
    
    if (!query) {
        showError('Įrašykite vaistinės kodą');
        return;
    }
    
    hideError();
    searchBtn.disabled = true;
    searchBtn.textContent = 'Ieškoma...';
    
    try {
        const response = await fetch('/api/search', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({query: query})
        });
        
        const data = await response.json();
        
        if (!data.ok) {
            showError(data.error || 'Klaida atliekant paiešką');
            searchBtn.disabled = false;
            searchBtn.textContent = 'Skenuoti';
            return;
        }
        
        currentSessionId = data.session_id;
        currentPharmacyInfo = data.pharmacy_info;
        
        // Store the original search query
        const searchQuery = searchInput.value.trim().toUpperCase();
        const displayCode = searchQuery.startsWith('F') ? searchQuery : 'F' + searchQuery;
        
        computerMapping = {};
		data.computers.forEach(comp => {
			computerMapping[comp.ip] = {
				hostname: comp.hostname,
				shortName: getShortHostname(comp.hostname),
				fullData: comp
    };
});
        
        // Override pharmacy_code with user input
        data.pharmacy_info.pharmacy_code = displayCode;
        
        showDashboard(data.computers, data.pharmacy_info);
        
    } catch (error) {
        console.error('Search error:', error);
        showError('Serverio klaida');
        searchBtn.disabled = false;
        searchBtn.textContent = 'Skenuoti';
    }
}

function getShortHostname(hostname) {
    const parts = hostname.split('-');
    return parts.length > 1 ? parts[parts.length - 1] : hostname;
}

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.style.display = 'block';
}

function hideError() {
    errorMessage.textContent = '';
    errorMessage.style.display = 'none';
}

// Dashboard Functions
function showDashboard(computers, pharmacyInfo) {
    searchView.classList.remove('active');
    setTimeout(() => {
        dashboardView.classList.add('active');
    }, 50);
    
    pharmacyTitle.textContent = `Vaistinės "${pharmacyInfo.pharmacy_code}" informacija:`;
    
    // PATAISYTA: išsaugoti pilnus duomenis į computerMapping
    computerMapping = {};
    computers.forEach(comp => {
        computerMapping[comp.ip] = {
            hostname: comp.hostname,
            shortName: getShortHostname(comp.hostname),
            fullData: comp  // Išsaugoti VISUS duomenis
        };
    });
    
    createPharmacyInfoSection(pharmacyInfo);
    createComputerCards(computers);
    createPrinterCard(computers);
    initializeGraph(computers);
    startStatusPolling();
    startGraphUpdates();
}

function createPharmacyInfoSection(info) {
    pharmacyInfoSection.innerHTML = `
        <div class="pharmacy-info-grid">
            <div class="info-field">
                <div class="info-field-label">Adresas:</div>
                <div class="info-field-value">
                    <span>${info.adresas}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${info.adresas.replace(/'/g, "\\'")}', this)">Kopijuoti</button>
                </div>
            </div>
            <div class="info-field">
                <div class="info-field-label">Telefono numeris:</div>
                <div class="info-field-value">
                    <span>${info.telefonas}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${info.telefonas}', this)">Kopijuoti</button>
                </div>
            </div>
            <div class="info-field">
                <div class="info-field-label">Darbo laikas I-V:</div>
                <div class="info-field-value">
                    <span>${info.darbo_laikas_i_v}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${info.darbo_laikas_i_v}', this)">Kopijuoti</button>
                </div>
            </div>
            <div class="info-field">
                <div class="info-field-label">Darbo laikas VI:</div>
                <div class="info-field-value">
                    <span>${info.darbo_laikas_vi}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${info.darbo_laikas_vi}', this)">Kopijuoti</button>
                </div>
            </div>
            <div class="info-field">
                <div class="info-field-label">Darbo laikas VII:</div>
                <div class="info-field-value">
                    <span>${info.darbo_laikas_vii}</span>
                    <button class="copy-btn" onclick="copyToClipboard('${info.darbo_laikas_vii}', this)">Kopijuoti</button>
                </div>
            </div>
        </div>
        <button class="call-help-btn" onclick="window.open('${info.wordpress_url}', '_blank')">
            <svg width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
                <path d="M3.654 1.328a.678.678 0 0 0-1.015-.063L1.605 2.3c-.483.484-.661 1.169-.45 1.77a17.568 17.568 0 0 0 4.168 6.608 17.569 17.569 0 0 0 6.608 4.168c.601.211 1.286.033 1.77-.45l1.034-1.034a.678.678 0 0 0-.063-1.015l-2.307-1.794a.678.678 0 0 0-.58-.122l-2.19.547a1.745 1.745 0 0 1-1.657-.459L5.482 8.062a1.745 1.745 0 0 1-.46-1.657l.548-2.19a.678.678 0 0 0-.122-.58L3.654 1.328zM1.884.511a1.745 1.745 0 0 1 2.612.163L6.29 2.98c.329.423.445.974.315 1.494l-.547 2.19a.678.678 0 0 0 .178.643l2.457 2.457a.678.678 0 0 0 .644.178l2.189-.547a1.745 1.745 0 0 1 1.494.315l2.306 1.794c.829.645.905 1.87.163 2.611l-1.034 1.034c-.74.74-1.846 1.065-2.877.702a18.634 18.634 0 0 1-7.01-4.42 18.634 18.634 0 0 1-4.42-7.009c-.362-1.03-.037-2.137.703-2.877L1.885.511z"/>
            </svg>
            Kviesti pagalbą
        </button>
    `;
}

function copyToClipboard(text, button) {
    navigator.clipboard.writeText(text).then(() => {
        const originalText = button.textContent;
        button.textContent = 'Nukopijuota!';
        button.style.background = '#10b981';
        setTimeout(() => {
            button.textContent = originalText;
            button.style.background = '';
        }, 2000);
    });
}

window.copyToClipboard = copyToClipboard;

function createComputerCards(computers) {
    computerCards.innerHTML = '';
    
    computers.forEach((computer, index) => {
        const card = createComputerCard(computer);
        card.style.animationDelay = `${index * 0.1}s`;
        computerCards.appendChild(card);
    });
}

function createComputerCard(computer) {
    const card = document.createElement('div');
    card.className = 'computer-card status-pending';
    card.dataset.ip = computer.ip;
    
    const header = document.createElement('div');
    header.className = 'card-header';
    header.innerHTML = `
        <div class="card-info">
            <div class="card-hostname">${computer.hostname}</div>
            <div class="card-ip">${computer.ip}</div>
        </div>
        <div class="status-indicator pending"></div>
    `;
    
    const statusMsg = document.createElement('div');
    statusMsg.className = 'status-message';
    
    const screenshotContainer = document.createElement('div');
    screenshotContainer.className = 'screenshot-container';
    screenshotContainer.dataset.hostname = computer.hostname;
    screenshotContainer.dataset.ip = computer.ip;
    screenshotContainer.innerHTML = `
        <div class="screenshot-loading">
            <div class="spinner"></div>
            <div>Gaunamas screenshot...</div>
        </div>
    `;
    
    screenshotContainer.addEventListener('click', (e) => {
    const img = screenshotContainer.querySelector('img');
    if (img) {
        connectVNC(computer.hostname, computer.ip);
    }
});
    
    const infoSection = document.createElement('div');
    infoSection.className = 'info-section';
    
    const cpuShort = computer.processor.length > 45 ? computer.processor.substring(0, 42) + '...' : computer.processor;
    
    const ramRow = computer.memory && computer.memory !== 'N/A' 
        ? `<div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M1 3a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h4.586a1 1 0 0 0 .707-.293l.353-.353a.5.5 0 0 1 .708 0l.353.353a1 1 0 0 0 .707.293H13a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H1Zm.5 1h3a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5Zm5 0h3a.5.5 0 0 1 .5.5v4a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-4a.5.5 0 0 1 .5-.5Zm4.5.5a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5Zm0 2a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5Zm0 2a.5.5 0 0 1 .5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5Z"/>
                </svg>
                RAM
            </div>
            <div class="info-value">${computer.memory}</div>
        </div>`
        : '';
    
    const displayPrimary = typeof computer.display === 'object' 
        ? (computer.display.primary || 'N/A') 
        : (computer.display || 'N/A');
    
    infoSection.innerHTML = `
    <div class="info-row">
        <div class="info-label">
            <svg fill="currentColor" viewBox="0 0 16 16">
                <path d="M5 0a.5.5 0 0 1 .5.5V2h1V.5a.5.5 0 0 1 1 0V2h1V.5a.5.5 0 0 1 1 0V2h1V.5a.5.5 0 0 1 1 0V2A2.5 2.5 0 0 1 14 4.5h1.5a.5.5 0 0 1 0 1H14v1h1.5a.5.5 0 0 1 0 1H14v1h1.5a.5.5 0 0 1 0 1H14v1h1.5a.5.5 0 0 1 0 1H14a2.5 2.5 0 0 1-2.5 2.5v1.5a.5.5 0 0 1-1 0V14h-1v1.5a.5.5 0 0 1-1 0V14h-1v1.5a.5.5 0 0 1-1 0V14h-1v1.5a.5.5 0 0 1-1 0V14A2.5 2.5 0 0 1 2 11.5H.5a.5.5 0 0 1 0-1H2v-1H.5a.5.5 0 0 1 0-1H2v-1H.5a.5.5 0 0 1 0-1H2v-1H.5a.5.5 0 0 1 0-1H2A2.5 2.5 0 0 1 4.5 2V.5A.5.5 0 0 1 5 0zm-.5 3A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 11.5 3h-7zM5 6.5A1.5 1.5 0 0 1 6.5 5h3A1.5 1.5 0 0 1 11 6.5v3A1.5 1.5 0 0 1 9.5 11h-3A1.5 1.5 0 0 1 5 9.5v-3zM6.5 6a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3z"/>
            </svg>
            CPU
        </div>
        <div class="info-value">${cpuShort}</div>
    </div>
    ${ramRow}
    <div class="info-row">
        <div class="info-label">
            <svg fill="currentColor" viewBox="0 0 16 16">
                <path d="M0 3a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3zm14 0a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V3z"/>
                <path d="M3 5.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5zM3 8a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8zm0 2.5a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 0 1h-6a.5.5 0 0 1-.5-.5z"/>
            </svg>
            OS
        </div>
        <div class="info-value">${computer.os}</div>
    </div>
`;
    
    const diskSection = createDiskSection(computer.disk_info);
    
    const moreInfoBtn = document.createElement('button');
    moreInfoBtn.className = 'more-info-btn';
    moreInfoBtn.textContent = 'Daugiau informacijos';
    moreInfoBtn.onclick = () => expandCard(card, computer);
    
    card.appendChild(header);
    card.appendChild(statusMsg);
    card.appendChild(screenshotContainer);
    card.appendChild(infoSection);
    card.appendChild(diskSection);
    card.appendChild(moreInfoBtn);
    
    return card;
}

function createDiskSection(diskInfo) {
    const section = document.createElement('div');
    section.className = 'disk-section';
    
    if (!diskInfo || diskInfo.length === 0) {
        return section;
    }
    
    diskInfo.forEach(disk => {
        const diskBar = document.createElement('div');
        diskBar.className = 'disk-bar';
        
        const percent = disk.percent_used;
        let colorClass = 'ok';
        if (percent >= 85) colorClass = 'danger';
        else if (percent >= 70) colorClass = 'warning';
        
        diskBar.innerHTML = `
    <div class="disk-header">
        <div class="disk-letter">
            <svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16" style="margin-right: 6px; vertical-align: middle;">
                <path d="M4 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2H4zm0 1h8a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1z"/>
                <path d="M6 4.5a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3a.5.5 0 0 1-.5-.5zm0 2a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3a.5.5 0 0 1-.5-.5zm0 2a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3a.5.5 0 0 1-.5-.5zm0 2a.5.5 0 0 1 .5-.5h3a.5.5 0 0 1 0 1h-3a.5.5 0 0 1-.5-.5z"/>
            </svg>
            ${disk.letter}
        </div>
                <div class="disk-info">${disk.free_gb.toFixed(1)} GiB laisva iš ${disk.total_gb.toFixed(1)} GiB</div>
            </div>
            <div class="progress-bar-bg">
                <div class="progress-bar-fill ${colorClass}" style="width: ${percent}%"></div>
            </div>
            <div class="disk-percent">${percent.toFixed(1)}% užimta</div>
        `;
        
        section.appendChild(diskBar);
    });
    
    return section;
}

function expandCard(card, computer) {
    if (card.classList.contains('expanded')) {
        return;
    }
    
    const allCards = document.querySelectorAll('.computer-card');
    allCards.forEach(c => {
        if (c.classList.contains('expanded')) {
            collapseCard(c);
        }
    });
    
    allCards.forEach(c => {
        if (c !== card) {
            c.style.display = 'none';
        }
    });
    
    card.classList.add('expanded');
    
    const moreBtn = card.querySelector('.more-info-btn');
    if (moreBtn) {
        moreBtn.style.display = 'none';
    }
    
    const expandedContainer = createExpandedInfoContainer(computer, card);
    card.appendChild(expandedContainer);
    
    setTimeout(() => {
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
}

function collapseCard(card) {
    card.classList.remove('expanded');
    
    const moreBtn = card.querySelector('.more-info-btn');
    if (moreBtn) {
        moreBtn.style.display = '';
    }
    
    const expandedContainer = card.querySelector('.expanded-info-container');
    if (expandedContainer) {
        expandedContainer.remove();
    }
    
    const allCards = document.querySelectorAll('.computer-card');
    allCards.forEach(c => {
        c.style.display = '';
        c.classList.remove('faded');
    });
}

function createExpandedInfoContainer(computer, card) {
    const container = document.createElement('div');
    container.className = 'expanded-info-container';
    
    const backBtn = document.createElement('button');
    backBtn.className = 'back-btn';
    backBtn.textContent = '← Grįžti';
    backBtn.onclick = (e) => {
        e.stopPropagation();
        collapseCard(card);
    };
    
    const columns = document.createElement('div');
    columns.className = 'expanded-columns';
    
    const leftSide = document.createElement('div');
    leftSide.className = 'expanded-left';
    
    const origScreenshot = card.querySelector('.screenshot-container');
if (origScreenshot) {
    const screenshot = origScreenshot.cloneNode(true);
    screenshot.addEventListener('click', (e) => {
        connectVNC(computer.hostname, computer.ip);
    });
    leftSide.appendChild(screenshot);
    
    // Add VNC connect button below screenshot
    const vncBtn = document.createElement('button');
    vncBtn.className = 'btn-primary';
    vncBtn.style.cssText = 'width: 100%; margin-top: 1rem;';
    vncBtn.innerHTML = `
        <svg width="18" height="18" fill="currentColor" viewBox="0 0 16 16" style="margin-right: 8px; vertical-align: middle;">
            <path d="M0 5a2 2 0 0 1 2-2h7.5a2 2 0 0 1 1.983 1.738l3.11-1.382A1 1 0 0 1 16 4.269v7.462a1 1 0 0 1-1.406.913l-3.111-1.382A2 2 0 0 1 9.5 13H2a2 2 0 0 1-2-2V5z"/>
        </svg>
        Prisijungti prie kompiuterio
    `;
    vncBtn.onclick = () => connectVNC(computer.hostname, computer.ip);
    leftSide.appendChild(vncBtn);
}
    
    const origInfo = card.querySelector('.info-section');
    if (origInfo) {
        const info = origInfo.cloneNode(true);
        leftSide.appendChild(info);
    }
    
    const origDisk = card.querySelector('.disk-section');
    if (origDisk && origDisk.children.length > 0) {
        const disk = origDisk.cloneNode(true);
        leftSide.appendChild(disk);
    }
    
    const expanded = document.createElement('div');
    expanded.className = 'expanded-info';
    
    const softemia = computer.software.softemia || 'Neįdiegta';
    const gosign = computer.software.gosign || 'Neįdiegta';
    
    // ESET detection from full software string
    const eset = computer.software_full && computer.software_full.toLowerCase().includes('eset') 
        ? (computer.software_full.match(/ESET[^,]*/i)?.[0]?.trim() || 'Įdiegta')
        : 'Neįdiegta';
    
    const displayPrimary = typeof computer.display === 'object' 
        ? (computer.display.primary || 'N/A') 
        : (computer.display || 'N/A');
    const displaySecondary = typeof computer.display === 'object' 
        ? computer.display.secondary 
        : null;
    
    const displayRows = displaySecondary 
        ? `<div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 4s0-2 2-2h12s2 0 2 2v6s0 2-2 2h-4c0 .667.083 1.167.25 1.5H11a.5.5 0 0 1 0 1H5a.5.5 0 0 1 0-1h.75c.167-.333.25-.833.25-1.5H2s-2 0-2-2V4zm1.398-.855a.758.758 0 0 0-.254.302A1.46 1.46 0 0 0 1 4.01V10c0 .325.078.502.145.602.07.105.17.188.302.254a1.464 1.464 0 0 0 .538.143L2.01 11H14c.325 0 .502-.078.602-.145a.758.758 0 0 0 .254-.302 1.464 1.464 0 0 0 .143-.538L15 9.99V4c0-.325-.078-.502-.145-.602a.757.757 0 0 0-.302-.254A1.46 1.46 0 0 0 13.99 3H2c-.325 0-.502.078-.602.145z"/>
                </svg>
                Pirmas ekranas
            </div>
            <div class="info-value">${displayPrimary}</div>
        </div>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 4s0-2 2-2h12s2 0 2 2v6s0 2-2 2h-4c0 .667.083 1.167.25 1.5H11a.5.5 0 0 1 0 1H5a.5.5 0 0 1 0-1h.75c.167-.333.25-.833.25-1.5H2s-2 0-2-2V4zm1.398-.855a.758.758 0 0 0-.254.302A1.46 1.46 0 0 0 1 4.01V10c0 .325.078.502.145.602.07.105.17.188.302.254a1.464 1.464 0 0 0 .538.143L2.01 11H14c.325 0 .502-.078.602-.145a.758.758 0 0 0 .254-.302 1.464 1.464 0 0 0 .143-.538L15 9.99V4c0-.325-.078-.502-.145-.602a.757.757 0 0 0-.302-.254A1.46 1.46 0 0 0 13.99 3H2c-.325 0-.502.078-.602.145z"/>
                </svg>
                Antras ekranas
            </div>
            <div class="info-value">${displaySecondary}</div>
        </div>`
        : `<div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 4s0-2 2-2h12s2 0 2 2v6s0 2-2 2h-4c0 .667.083 1.167.25 1.5H11a.5.5 0 0 1 0 1H5a.5.5 0 0 1 0-1h.75c.167-.333.25-.833.25-1.5H2s-2 0-2-2V4zm1.398-.855a.758.758 0 0 0-.254.302A1.46 1.46 0 0 0 1 4.01V10c0 .325.078.502.145.602.07.105.17.188.302.254a1.464 1.464 0 0 0 .538.143L2.01 11H14c.325 0 .502-.078.602-.145a.758.758 0 0 0 .254-.302 1.464 1.464 0 0 0 .143-.538L15 9.99V4c0-.325-.078-.502-.145-.602a.757.757 0 0 0-.302-.254A1.46 1.46 0 0 0 13.99 3H2c-.325 0-.502.078-.602.145z"/>
                </svg>
                Ekranas
            </div>
            <div class="info-value">${displayPrimary}</div>
        </div>`;
    
    expanded.innerHTML = `
        <h3>Greitosios komandos</h3>
        <div class="quick-actions">
            <button class="quick-action-btn" onclick="killMonitors('${computer.hostname}', '${computer.ip}')">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M2.146 2.854a.5.5 0 1 1 .708-.708L8 7.293l5.146-5.147a.5.5 0 0 1 .708.708L8.707 8l5.147 5.146a.5.5 0 0 1-.708.708L8 8.707l-5.146 5.147a.5.5 0 0 1-.708-.708L7.293 8 2.146 2.854Z"/>
                </svg>
                Isjungti reklamas
            </button>
            <button class="quick-action-btn" onclick="restartSpooler('${computer.hostname}', '${computer.ip}')">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path fill-rule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z"/>
                    <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z"/>
                </svg>
                Spooler perkrovimas
            </button>
            <button class="quick-action-btn" onclick="openRemoteCMD('${computer.hostname}', '${computer.ip}')">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 3a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V3zm10.5 1a.5.5 0 0 0-.5.5v2a.5.5 0 0 0 .5.5h2a.5.5 0 0 0 .5-.5v-2a.5.5 0 0 0-.5-.5h-2zM3 7.5a.5.5 0 0 0 .5.5h5a.5.5 0 0 0 0-1h-5a.5.5 0 0 0-.5.5zM3.5 10a.5.5 0 0 0 0 1h8a.5.5 0 0 0 0-1h-8z"/>
                </svg>
                Nuotolinis CMD
            </button>
            <button class="quick-action-btn" onclick="updateHelp('${computer.hostname}', '${computer.ip}')">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z"/>
                    <path d="M7.646 11.854a.5.5 0 0 0 .708 0l3-3a.5.5 0 0 0-.708-.708L8.5 10.293V1.5a.5.5 0 0 0-1 0v8.793L5.354 8.146a.5.5 0 1 0-.708.708l3 3z"/>
                </svg>
                Atnaujinti pagalba
            </button>
            <button class="quick-action-btn" onclick="customFunction1('${computer.hostname}', '${computer.ip}')">
    <svg fill="currentColor" viewBox="0 0 16 16">
        <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/>
        <path fill-rule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/>
    </svg>
    Įjungti reklamas
</button>
            <button class="quick-action-btn" onclick="customFunction2('${computer.hostname}', '${computer.ip}')">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/>
                    <path fill-rule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/>
                </svg>
                Funkcija ekstra
            </button>
        </div>
        
        <h3>Issami informacija</h3>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M6 1H1v14h5V1zm9 0h-5v5h5V1zm0 9h-5v5h5v-5zM0 1a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V1zm9 0a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V1zm1.5 4a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1h-3zm0 9a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1h-3zm0-2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1h-3zm0-2a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1h-3zm-7-7a.5.5 0 0 0-.5.5v10a.5.5 0 0 0 1 0v-10a.5.5 0 0 0-.5-.5z"/>
                </svg>
                Gamintojas
            </div>
            <div class="info-value">${computer.manufacturer}</div>
        </div>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M0 1.5A.5.5 0 0 1 .5 1H2a.5.5 0 0 1 .485.379L2.89 3H14.5a.5.5 0 0 1 .491.592l-1.5 8A.5.5 0 0 1 13 12H4a.5.5 0 0 1-.491-.408L2.01 3.607 1.61 2H.5a.5.5 0 0 1-.5-.5zM5 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-7 1a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>
                </svg>
                Modelis
            </div>
            <div class="info-value">${computer.model}</div>
        </div>
        ${displayRows}
        <h4>Programinė įranga</h4>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M5.5 2A3.5 3.5 0 0 0 2 5.5v5A3.5 3.5 0 0 0 5.5 14h5a3.5 3.5 0 0 0 3.5-3.5V8a.5.5 0 0 1 1 0v2.5a4.5 4.5 0 0 1-4.5 4.5h-5A4.5 4.5 0 0 1 1 10.5v-5A4.5 4.5 0 0 1 5.5 1H8a.5.5 0 0 1 0 1H5.5z"/>
                    <path d="M16 3a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/>
                </svg>
                Softemia
            </div>
            <div class="info-value">${softemia}</div>
        </div>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M12.166 8.94c-.524 1.062-1.234 2.12-1.96 3.07A31.493 31.493 0 0 1 8 14.58a31.481 31.481 0 0 1-2.206-2.57c-.726-.95-1.436-2.008-1.96-3.07C3.304 7.867 3 6.862 3 6a5 5 0 0 1 10 0c0 .862-.305 1.867-.834 2.94zM8 16s6-5.686 6-10A6 6 0 0 0 2 6c0 4.314 6 10 6 10z"/>
                    <path d="M8 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm0 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
                </svg>
                GoSign
            </div>
            <div class="info-value">${gosign}</div>
        </div>
        <div class="info-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z"/>
                    <path d="M10.97 4.97a.235.235 0 0 0-.02.022L7.477 9.417 5.384 7.323a.75.75 0 0 0-1.06 1.06L6.97 11.03a.75.75 0 0 0 1.079-.02l3.992-4.99a.75.75 0 0 0-1.071-1.05z"/>
                </svg>
                ESET
            </div>
            <div class="info-value">${eset}</div>
        </div>
    `;
    
    columns.appendChild(leftSide);
    columns.appendChild(expanded);
    
    container.appendChild(backBtn);
    container.appendChild(columns);
    
    return container;
}

function createPrinterCard(computers) {
    const printersMap = new Map();
    
    const pajamaComputers = computers.filter(comp => 
        comp.hostname.toUpperCase().includes('PAJAM') || 
        comp.hostname.toUpperCase().includes('PAJAMAV')
    );
    
    const computersToCheck = pajamaComputers.length > 0 ? pajamaComputers : computers;
    
    computersToCheck.forEach(computer => {
        if (computer.printers && computer.printers !== 'nan' && computer.printers.trim() !== '') {
            const printers = computer.printers.split(',').map(p => p.trim());
            printers.forEach(p => {
                if (p) {
                    const normalizedName = p.replace(/\s*\(Copy\s+\d+\)\s*$/i, '').trim();
                    printersMap.set(normalizedName, (printersMap.get(normalizedName) || 0) + 1);
                }
            });
        }
    });
    
    const printers = Array.from(printersMap.keys()).sort();
    
    if (printers.length === 0) {
        printerCard.innerHTML = `
            <h2>Vaistinės spausdintuvai</h2>
            <div class="printer-item">
                <div class="printer-icon">🖨️</div>
                <div class="printer-name">Nerasta spausdintuvų</div>
            </div>
        `;
        return;
    }
    
    let html = '<h2>Vaistinės spausdintuvai</h2>';
    printers.forEach(printer => {
        html += `
            <div class="printer-item">
                <div class="printer-icon">🖨️</div>
                <div class="printer-name">${printer}</div>
            </div>
        `;
    });
    
    printerCard.innerHTML = html;
}

// Status Polling
function startStatusPolling() {
    statusPollInterval = setInterval(pollStatus, 1000);
    pollStatus();
    
    Object.keys(computerMapping).forEach(ip => {
        showProcessLoader(ip);
    });
    
    setTimeout(startProcessChecking, 3000);
}

function startProcessChecking() {
    Object.keys(computerMapping).forEach(ip => {
        checkAndUpdateProcesses(ip);
    });
}

async function checkAndUpdateProcesses(ip, silent = false) {
    if (!silent) {
        const card = document.querySelector(`.computer-card[data-ip="${ip}"]`);
        const existingProcesses = card?.querySelector('.process-statuses');
        
        if (!existingProcesses) {
            showProcessLoader(ip);
        }
    }
    
    const processes = await checkProcesses(ip);
    if (processes) {
        updateProcessStatuses(ip, processes);
    }
}

function showProcessLoader(ip) {
    const card = document.querySelector(`.computer-card[data-ip="${ip}"]`);
    if (!card) return;
    
    const infoSection = card.querySelector('.info-section');
    if (!infoSection) return;
    
    if (infoSection.querySelector('.process-loader')) return;
    
    const loader = document.createElement('div');
    loader.className = 'process-loader';
    loader.innerHTML = `
        <div class="info-separator"></div>
        <div class="loader-content">
            <div class="mini-spinner"></div>
            <span>Tikrinamos kritinės programėlės...</span>
        </div>
    `;
    
    infoSection.appendChild(loader);
    
    // PRIDĖTI: AI loader iškart, bet API call bus vėliau
    let aiContainer = document.createElement('div');
    aiContainer.className = 'ai-analysis-container';
    aiContainer.innerHTML = `
        <div class="info-separator"></div>
        <div class="ai-loader">
            <div class="mini-spinner"></div>
            <span>Gaunama DI nuomonė...</span>
        </div>
    `;
    infoSection.appendChild(aiContainer);
}

function stopStatusPolling() {
    if (statusPollInterval) {
        clearInterval(statusPollInterval);
        statusPollInterval = null;
    }
}

async function pollStatus() {
    if (!currentSessionId) return;
    
    try {
        const response = await fetch(`/api/status/${currentSessionId}`);
        const data = await response.json();
        
        if (!data.ok) {
            console.error('Status poll error:', data.error);
            return;
        }
        
        updateCardStatuses(data.statuses);
        updateGraphData(data.statuses);
        
    } catch (error) {
        console.error('Status poll exception:', error);
    }
}

function updateCardStatuses(statuses) {
    Object.entries(statuses).forEach(([ip, status]) => {
        const card = document.querySelector(`.computer-card[data-ip="${ip}"]`);
        if (!card) return;
        
        card.classList.remove('status-pending', 'status-online', 'status-offline', 'status-unstable');
        card.classList.add(`status-${status.status}`);
        
        const indicator = card.querySelector('.status-indicator');
        indicator.className = `status-indicator ${status.status}`;
        
        const statusMsg = card.querySelector('.status-message');
        if (status.status === 'unstable') {
            statusMsg.textContent = 'Ryšys su kompiuteriu nestabilus';
        } else if (status.status === 'offline') {
            statusMsg.textContent = 'Kompiuteris nepasiekiamas';
        } else {
            statusMsg.textContent = '';
        }
        
        if (status.screenshot) {
            const screenshotContainer = card.querySelector('.screenshot-container');
            const existingImg = screenshotContainer.querySelector('img');
            
            if (!existingImg) {
                screenshotContainer.innerHTML = `
                    <img src="/screenshots/${status.screenshot}?t=${Date.now()}" alt="Screenshot" style="opacity: 0;" />
                `;
                
                const img = screenshotContainer.querySelector('img');
                img.onload = () => {
                    img.style.transition = 'opacity 0.5s';
                    img.style.opacity = '1';
                };
            }
        }
    });
}

async function checkProcesses(ip) {
    if (!currentSessionId) return null;
    
    try {
        const response = await fetch(`/api/processes/${currentSessionId}/${ip}`);
        const data = await response.json();
        
        if (data.ok) {
            return data.processes;
        }
        return null;
    } catch (error) {
        console.error('Process check error:', error);
        return null;
    }
}

function updateProcessStatuses(ip, processes) {
    const card = document.querySelector(`.computer-card[data-ip="${ip}"]`);
    if (!card || !processes) return;
    
    const infoSection = card.querySelector('.info-section');
    if (!infoSection) return;
    
    const loader = infoSection.querySelector('.process-loader');
    if (loader) loader.remove();
    
    let processContainer = infoSection.querySelector('.process-statuses');
    if (!processContainer) {
        processContainer = document.createElement('div');
        processContainer.className = 'process-statuses';
        infoSection.appendChild(processContainer);
    }
    
    const getStatusButton = (status) => {
        if (status === true) {
            return '<button class="status-btn running">Veikia</button>';
        } else if (status === false) {
            return '<button class="status-btn not-running">Neveikia</button>';
        }
        return '<button class="status-btn unknown">Nežinoma</button>';
    };
    
    processContainer.innerHTML = `
        <div class="info-separator"></div>
        <div class="info-row process-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M5.5 2A3.5 3.5 0 0 0 2 5.5v5A3.5 3.5 0 0 0 5.5 14h5a3.5 3.5 0 0 0 3.5-3.5V8a.5.5 0 0 1 1 0v2.5a4.5 4.5 0 0 1-4.5 4.5h-5A4.5 4.5 0 0 1 1 10.5v-5A4.5 4.5 0 0 1 5.5 1H8a.5.5 0 0 1 0 1H5.5z"/>
                    <path d="M16 3a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/>
                </svg>
                SOFTEMIA
            </div>
            <div class="info-value process-status">
                ${getStatusButton(processes.softemia)}
            </div>
        </div>
        <div class="info-row process-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M12.166 8.94c-.524 1.062-1.234 2.12-1.96 3.07A31.493 31.493 0 0 1 8 14.58a31.481 31.481 0 0 1-2.206-2.57c-.726-.95-1.436-2.008-1.96-3.07C3.304 7.867 3 6.862 3 6a5 5 0 0 1 10 0c0 .862-.305 1.867-.834 2.94zM8 16s6-5.686 6-10A6 6 0 0 0 2 6c0 4.314 6 10 6 10z"/>
                    <path d="M8 8a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm0 1a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
                </svg>
                GOSIGN
            </div>
            <div class="info-value process-status">
                ${getStatusButton(processes.gosign)}
            </div>
        </div>
        <div class="info-row process-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3A1.5 1.5 0 0 1 7 2.5v3A1.5 1.5 0 0 1 5.5 7h-3A1.5 1.5 0 0 1 1 5.5v-3zM2.5 2a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zm6.5.5A1.5 1.5 0 0 1 10.5 1h3A1.5 1.5 0 0 1 15 2.5v3A1.5 1.5 0 0 1 13.5 7h-3A1.5 1.5 0 0 1 9 5.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zM1 10.5A1.5 1.5 0 0 1 2.5 9h3A1.5 1.5 0 0 1 7 10.5v3A1.5 1.5 0 0 1 5.5 15h-3A1.5 1.5 0 0 1 1 13.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3zm6.5.5A1.5 1.5 0 0 1 10.5 9h3a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 13.5v-3zm1.5-.5a.5.5 0 0 0-.5.5v3a.5.5 0 0 0 .5.5h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-.5-.5h-3z"/>
                </svg>
                RASO WEB
            </div>
            <div class="info-value process-status">
                ${getStatusButton(processes.raso_web)}
            </div>
        </div>
        <div class="info-row process-row">
            <div class="info-label">
                <svg fill="currentColor" viewBox="0 0 16 16">
                    <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z"/>
                    <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.434 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319z"/>
                </svg>
                RASO TM
            </div>
            <div class="info-value process-status">
                ${getStatusButton(processes.raso_tm)}
            </div>
        </div>
    `;
    
    // NOW call AI analysis - loader jau rodomas, bet data siunčiame tik dabar
    setTimeout(() => {
        requestAIAnalysis(card, ip, processes);
    }, 100);
}

async function requestAIAnalysis(card, ip, processes) {
    const infoSection = card.querySelector('.info-section');
    if (!infoSection) return;
    
    // PATIKRINTI AR KOMPIUTERIS PASIEKIAMAS
    const statusIndicator = card.querySelector('.status-indicator');
    const isOffline = statusIndicator && statusIndicator.classList.contains('offline');
    
    if (isOffline) {
        // Remove AI loader if exists
        const oldAI = infoSection.querySelector('.ai-analysis-container');
        if (oldAI) oldAI.remove();
        
        // Show offline message instead of calling AI
        const processContainer = infoSection.querySelector('.process-statuses');
        if (processContainer) {
            let aiContainer = document.createElement('div');
            aiContainer.className = 'ai-analysis-container';
            aiContainer.innerHTML = `
                <div class="info-separator"></div>
                <div class="ai-analysis-error">
                    ⚠️ Kompiuteris nepasiekiamas, dirbtinis intelektas vertinimo pateikti negali
                </div>
            `;
            processContainer.parentNode.insertBefore(aiContainer, processContainer.nextSibling);
        }
        return; // SUSTABDYTI ČIAU, NESIŲSTI AI API
    }
    
    // Find process container
    const processContainer = infoSection.querySelector('.process-statuses');
    if (!processContainer) {
        console.warn('Process container not found yet, cannot show AI analysis');
        return;
    }
    
    // Remove old AI container if exists ANYWHERE
    const oldAI = infoSection.querySelector('.ai-analysis-container');
    if (oldAI) oldAI.remove();
    
    // Create NEW AI container and insert AFTER processes
    let aiContainer = document.createElement('div');
    aiContainer.className = 'ai-analysis-container';
    aiContainer.innerHTML = `
        <div class="info-separator"></div>
        <div class="ai-loader">
            <div class="mini-spinner"></div>
            <span>Gaunama DI nuomonė...</span>
        </div>
    `;
    
    // Insert AFTER process container
    processContainer.parentNode.insertBefore(aiContainer, processContainer.nextSibling);
    
    // Get computer data from card
    const computer = getComputerDataFromCard(card, processes);
    
    try {
        const response = await fetch('/api/analyze-computer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(computer)
        });
        
        const data = await response.json();
        
        if (data.ok && data.analysis) {
            displayAIAnalysis(aiContainer, data.analysis);
        } else {
            console.error('AI analysis failed:', data);
            aiContainer.innerHTML = `
                <div class="info-separator"></div>
                <div class="ai-analysis-error">
                    ⚠️ Nepavyko gauti DI nuomonės: ${data.error || 'Nežinoma klaida'}
                </div>
            `;
        }
    } catch (error) {
        console.error('❌ AI analysis exception:', error);
        console.error('   Error type:', error.name);
        console.error('   Error message:', error.message);
        console.error('   Stack:', error.stack);
        
        if (error.message && error.message.includes('Failed to fetch')) {
            aiContainer.innerHTML = `
                <div class="info-separator"></div>
                <div class="ai-analysis-error">
                    ⚠️ Nepavyko prisijungti prie DI serverio
                </div>
            `;
        } else {
            aiContainer.innerHTML = `
                <div class="info-separator"></div>
                <div class="ai-analysis-error">
                    ⚠️ Klaida: ${error.message}
                </div>
            `;
        }
    }
}


function getComputerDataFromCard(card, processes) {
    const hostname = card.querySelector('.card-hostname')?.textContent || '';
    const ip = card.dataset.ip;
    
    // Get from computerMapping
    const computerData = computerMapping[ip];
    
    if (!computerData || !computerData.fullData) {
        console.error('❌ No fullData for', hostname, ip);
        return null;
    }
    
    const fullData = computerData.fullData;
    
    console.log('📊 Full computer data for', hostname, ':', fullData);
    
    // Get CPU
    const cpu = fullData.processor || '';
    
    // Get OS
    const os = fullData.os || '';
    
    // Get disk info - C: drive
    let disk_c = null;
    if (fullData.disk_info && Array.isArray(fullData.disk_info)) {
        const cDrive = fullData.disk_info.find(d => d.letter === 'C:');
        if (cDrive) {
            disk_c = {
                free_gb: cDrive.free_gb,
                total_gb: cDrive.total_gb,
                percent_used: cDrive.percent_used
            };
        }
    }
    
    // Get displays
    let display_primary = 'N/A';
    let display_secondary = null;
    
    if (typeof fullData.display === 'object') {
        display_primary = fullData.display.primary || 'N/A';
        display_secondary = fullData.display.secondary || null;
    } else {
        display_primary = fullData.display || 'N/A';
    }
    
    // Get software versions
    let softemia_version = null;
    let gosign_version = null;
    
    if (fullData.software) {
        if (fullData.software.softemia && fullData.software.softemia !== 'Neįdiegta') {
            const match = fullData.software.softemia.match(/\((\d+\.\d+\.\d+\.\d+)\)/);
            softemia_version = match ? match[1] : null;
        }
        
        if (fullData.software.gosign && fullData.software.gosign !== 'Neįdiegtas') {
            const match = fullData.software.gosign.match(/\((\d+\.\d+\.\d+\.\d+)\)/);
            gosign_version = match ? match[1] : null;
        }
    }
    
    // Get ESET from full software string
    let eset_info = 'Neįdiegta';
    if (fullData.software_full && fullData.software_full.toLowerCase().includes('eset')) {
        const esetMatch = fullData.software_full.match(/ESET[^,]*/i);
        eset_info = esetMatch ? esetMatch[0].trim() : 'Įdiegta';
    }
    
    // Build softemia and gosign objects with running status
    const softemia = {
        running: processes.softemia === true,
        installed: processes.softemia !== null,
        version: softemia_version
    };
    
    const gosign = {
        running: processes.gosign === true,
        installed: processes.gosign !== null,
        version: gosign_version
    };
    
    const isKasa = hostname.toUpperCase().includes('KASA');
    
    const result = {
        hostname: hostname,
        ip: ip,
        cpu: cpu,
        os: os,
        disk_c: disk_c,
        display_primary: display_primary,
        display_secondary: display_secondary,
        softemia: softemia,
        gosign: gosign,
        eset: eset_info,
        raso_web: isKasa ? processes.raso_web : true,
        raso_tm: isKasa ? processes.raso_tm : true
    };
    
    console.log('📤 Sending to AI:', result);
    
    return result;
}

function displayAIAnalysis(container, analysis) {
    // Check if analysis is OK or empty
    const trimmed = analysis.trim();
    
    if (!trimmed || trimmed === 'OK' || trimmed.length === 0) {
        // Everything is fine
        container.innerHTML = `
            <div class="info-separator"></div>
            <div class="ai-analysis-box ai-analysis-ok">
                <div class="ai-analysis-header">
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16" style="margin-right: 8px;">
                        <path d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0zm-3.97-3.03a.75.75 0 0 0-1.08.022L7.477 9.417 5.384 7.323a.75.75 0 0 0-1.06 1.06L6.97 11.03a.75.75 0 0 0 1.079-.02l3.992-4.99a.75.75 0 0 0-.01-1.05z"/>
                    </svg>
                    <span style="font-weight: 700;">DI nuomonė</span>
                </div>
                <div class="ai-analysis-content">
                    Kompiuterio būsena puiki, visos programos veikia.
                </div>
            </div>
        `;
        return;
    }
    
    // Has issues
    container.innerHTML = `
        <div class="info-separator"></div>
        <div class="ai-analysis-box ai-analysis-warning">
            <div class="ai-analysis-header">
                <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16" style="margin-right: 8px;">
                    <path d="M8 16A8 8 0 1 0 8 0a8 8 0 0 0 0 16zm.93-9.412-1 4.705c-.07.34.029.533.304.533.194 0 .487-.07.686-.246l-.088.416c-.287.346-.92.598-1.465.598-.703 0-1.002-.422-.808-1.319l.738-3.468c.064-.293.006-.399-.287-.47l-.451-.081.082-.381 2.29-.287zM8 5.5a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/>
                </svg>
                <span style="font-weight: 700;">DI nuomonė</span>
            </div>
            <div class="ai-analysis-content">
                ${analysis}
            </div>
        </div>
    `;
}

// Graph Functions
function initializeGraph(computers) {
    graphData = {};
    computers.forEach(computer => {
        graphData[computer.ip] = [];
    });
    
    createGraphLegend(computers);
}

function createGraphLegend(computers) {
    graphLegend.innerHTML = '';
    
    computers.forEach((computer, index) => {
        const color = COLORS[index % COLORS.length];
        const shortName = computerMapping[computer.ip].shortName;
        
        const item = document.createElement('div');
        item.className = 'legend-item';
        item.innerHTML = `
            <div class="legend-color" style="background: ${color}"></div>
            <div class="legend-label">${shortName}</div>
        `;
        
        graphLegend.appendChild(item);
    });
}

function updateGraphData(statuses) {
    const now = Date.now();
    
    Object.entries(statuses).forEach(([ip, status]) => {
        if (!graphData[ip]) {
            graphData[ip] = [];
        }
        
        graphData[ip].push({
            timestamp: now,
            responseTime: status.response_time
        });
        
        if (graphData[ip].length > MAX_GRAPH_POINTS) {
            graphData[ip].shift();
        }
    });
}

function startGraphUpdates() {
    graphUpdateInterval = setInterval(drawGraph, 500);
    drawGraph();
}

function stopGraphUpdates() {
    if (graphUpdateInterval) {
        clearInterval(graphUpdateInterval);
        graphUpdateInterval = null;
    }
}

function drawGraph() {
    const canvas = pingCanvas;
    const ctx = canvas.getContext('2d');
    
    const width = canvas.width;
    const height = canvas.height;
    const margin = 50;
    const graphWidth = width - 2 * margin;
    const graphHeight = height - 2 * margin;
    
    // Dark mode support
    const isDarkMode = document.body.classList.contains('dark-mode');
    ctx.fillStyle = isDarkMode ? '#27272a' : '#fafaf9';
    ctx.fillRect(0, 0, width, height);
    
    // ... likusys kodas lieka toks pats
    
    let maxPing = 100;
    Object.values(graphData).forEach(points => {
        points.forEach(point => {
            if (point.responseTime !== null && point.responseTime > maxPing) {
                maxPing = point.responseTime;
            }
        });
    });
    maxPing = Math.max(maxPing, 10);
    maxPing = Math.ceil(maxPing / 10) * 10;
    
    ctx.fillStyle = '#71717a';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    
    ctx.strokeStyle = 'rgba(228, 228, 231, 0.8)';
    ctx.lineWidth = 1;
    
    for (let i = 0; i <= 5; i++) {
        const y = margin + (graphHeight / 5) * i;
        const value = maxPing - (maxPing / 5) * i;
        
        ctx.fillText(`${Math.round(value)}ms`, margin - 10, y);
        
        ctx.beginPath();
        ctx.moveTo(margin, y);
        ctx.lineTo(margin + graphWidth, y);
        ctx.stroke();
    }
    
    ctx.beginPath();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.moveTo(margin, margin + graphHeight);
    ctx.lineTo(margin + graphWidth, margin + graphHeight);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(margin, margin);
    ctx.lineTo(margin, margin + graphHeight);
    ctx.stroke();
    
    let colorIndex = 0;
    Object.entries(graphData).forEach(([ip, points]) => {
        if (points.length === 0) return;
        
        const color = COLORS[colorIndex % COLORS.length];
        colorIndex++;
        
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        let pathStarted = false;
        
        points.forEach((point, index) => {
            const x = margin + (graphWidth / MAX_GRAPH_POINTS) * index;
            
            if (point.responseTime === null) {
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.arc(x, margin + graphHeight - 5, 5, 0, 2 * Math.PI);
                ctx.fill();
                
                pathStarted = false;
            } else {
                const y = margin + graphHeight - (point.responseTime / maxPing) * graphHeight;
                const clampedY = Math.max(margin, Math.min(margin + graphHeight, y));
                
                if (!pathStarted) {
                    ctx.beginPath();
                    ctx.moveTo(x, clampedY);
                    pathStarted = true;
                } else {
                    ctx.lineTo(x, clampedY);
                }
            }
        });
        
        if (pathStarted) {
            ctx.stroke();
        }
    });
}

// Return to Search
async function returnToSearch() {
    if (currentSessionId) {
        try {
            await fetch(`/api/cleanup/${currentSessionId}`, {
                method: 'POST'
            });
        } catch (error) {
            console.error('Cleanup error:', error);
        }
        
        currentSessionId = null;
    }
    
    stopStatusPolling();
    stopGraphUpdates();
    
    graphData = {};
    computerMapping = {};
    currentPharmacyInfo = null;
    
    dashboardView.classList.remove('active');
    
    setTimeout(() => {
        computerCards.innerHTML = '';
        printerCard.innerHTML = '';
        pharmacyInfoSection.innerHTML = '';
        
        const ctx = pingCanvas.getContext('2d');
        ctx.clearRect(0, 0, pingCanvas.width, pingCanvas.height);
    }, 300);
    
    setTimeout(() => {
        searchView.classList.add('active');
    }, 350);
    
    searchInput.value = '';
    searchBtn.disabled = false;
    searchBtn.textContent = 'Skenuoti';
    hideError();
}

// Screenshot overlay functions
function showScreenshotOverlay(imageSrc, hostname, ip) {
    const overlay = document.createElement('div');
    overlay.className = 'screenshot-overlay active';
    overlay.innerHTML = `
        <div class="screenshot-overlay-close">×</div>
        <img src="${imageSrc}" alt="${hostname}">
        <div class="screenshot-overlay-info">
            ${hostname} (${ip}) - Spausk dukart jungtiesi per VNC
        </div>
    `;
    
    document.body.appendChild(overlay);
    
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.className === 'screenshot-overlay-close') {
            closeScreenshotOverlay(overlay);
        }
    });
    
    const img = overlay.querySelector('img');
    img.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        connectVNC(hostname, ip);
        closeScreenshotOverlay(overlay);
    });
    
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            closeScreenshotOverlay(overlay);
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);
}

function closeScreenshotOverlay(overlay) {
    overlay.classList.remove('active');
    setTimeout(() => {
        overlay.remove();
    }, 200);
}

function connectVNC(hostname, ip) {
    console.log(`🔌 Connecting to VNC: ${hostname} (${ip})`);
    
    showNotification(`Jungiamasi prie ${hostname}...`, 'info');
    
    fetch('/api/vnc/connect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            hostname: hostname,
            ip: ip
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.ok) {
            showNotification(`✅ Prijungta prie ${hostname}`, 'success');
        } else {
            showNotification(`❌ Klaida: ${data.error}`, 'error');
            console.error('VNC connection error:', data.error);
        }
    })
    .catch(error => {
        showNotification(`❌ Nepavyko prisijungti`, 'error');
        console.error('VNC connection failed:', error);
    });
}

function showNotification(message, type = 'info') {
    const colors = {
        'info': '#3b82f6',
        'success': '#10b981',
        'error': '#ef4444'
    };
    
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${colors[type] || colors.info};
        color: white;
        padding: 16px 24px;
        border-radius: 12px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
        z-index: 10000;
        font-weight: 600;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Quick action functions
async function killMonitors(hostname, ip) {
    showNotification(`Išjungiamos reklamos ${hostname}...`, 'info');
    
    try {
        const response = await fetch('/api/remote-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                hostname: hostname,
                ip: ip,
                command: 'taskkill /im monitoriai.exe /f'
            })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            showNotification(`✅ Reklamos išjungtos ${hostname}`, 'success');
        } else {
            showNotification(`❌ Klaida: ${data.error}`, 'error');
        }
    } catch (error) {
        showNotification(`❌ Nepavyko išjungti reklamų`, 'error');
    }
}

async function restartSpooler(hostname, ip) {
    showNotification(`Perkraunamas Print Spooler ${hostname}...`, 'info');
    
    try {
        const response = await fetch('/api/remote-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                hostname: hostname,
                ip: ip,
                command: 'net stop spooler && net start spooler'
            })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            showNotification(`✅ Print Spooler perkrautas ${hostname}`, 'success');
        } else {
            showNotification(`❌ Klaida: ${data.error}`, 'error');
        }
    } catch (error) {
        showNotification(`❌ Nepavyko perkrauti spooler`, 'error');
    }
}

function openRemoteCMD(hostname, ip) {
    const modal = document.createElement('div');
    modal.className = 'cmd-modal';
    modal.innerHTML = `
        <div class="cmd-window">
            <div class="cmd-header">
                <div class="cmd-title">Remote CMD - ${hostname} (${ip})</div>
                <button class="cmd-close" onclick="this.closest('.cmd-modal').remove()">×</button>
            </div>
            <div class="cmd-output" id="cmdOutput">
                <div style="color: #0f0;">Microsoft Windows [Version 10.0.19045]</div>
                <div style="color: #0f0;">(c) Microsoft Corporation. All rights reserved.</div>
                <div style="margin-top: 1rem; color: #fff;">C:\\></div>
            </div>
            <div class="cmd-input-area">
                <input type="text" class="cmd-input" id="cmdInput" placeholder="Įveskite komandą..." />
                <button class="cmd-send" onclick="sendCMDCommand('${hostname}', '${ip}')">Siųsti</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    setTimeout(() => {
        const input = document.getElementById('cmdInput');
        input.focus();
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendCMDCommand(hostname, ip);
            }
        });
    }, 100);
    
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
}

async function sendCMDCommand(hostname, ip) {
    const input = document.getElementById('cmdInput');
    const output = document.getElementById('cmdOutput');
    const command = input.value.trim();
    
    if (!command) return;
    
    const cmdLine = document.createElement('div');
    cmdLine.style.color = '#fff';
    cmdLine.style.marginTop = '0.5rem';
    cmdLine.textContent = `C:\\> ${command}`;
    output.appendChild(cmdLine);
    
    input.value = '';
    input.disabled = true;
    
    const loading = document.createElement('div');
    loading.style.color = '#888';
    loading.textContent = 'Vykdoma...';
    output.appendChild(loading);
    output.scrollTop = output.scrollHeight;
    
    try {
        const response = await fetch('/api/remote-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostname, ip, command })
        });
        
        const data = await response.json();
        loading.remove();
        
        if (data.ok) {
            const result = document.createElement('div');
            result.style.color = '#ccc';
            result.style.whiteSpace = 'pre-wrap';
            result.textContent = data.output || 'Komanda įvykdyta sėkmingai';
            output.appendChild(result);
        } else {
            const error = document.createElement('div');
            error.style.color = '#f00';
            error.textContent = `Klaida: ${data.error}`;
            output.appendChild(error);
        }
        
        const prompt = document.createElement('div');
        prompt.style.color = '#fff';
        prompt.style.marginTop = '0.5rem';
        prompt.textContent = 'C:\\>';
        output.appendChild(prompt);
        
    } catch (error) {
        loading.remove();
        const errorDiv = document.createElement('div');
        errorDiv.style.color = '#f00';
        errorDiv.textContent = `Serverio klaida: ${error.message}`;
        output.appendChild(errorDiv);
    }
    
    input.disabled = false;
    input.focus();
    output.scrollTop = output.scrollHeight;
}

// Theme toggle
function initThemeToggle() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
    }
}

function toggleTheme() {
    const isDark = document.body.classList.toggle('dark-mode');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    showNotification(isDark ? '🌙 Tamsus režimas' : '☀️ Šviesus režimas', 'info');
}

initThemeToggle();
    
    // Update Help - background transfer with notification
async function updateHelp(hostname, ip) {
    const notificationId = `help-${Date.now()}`;
    showPersistentNotification(notificationId, `⏳ Perkeliama pagalba į ${hostname}...`, 'loading');
    
    try {
        const response = await fetch('/api/transfer-pagalba', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hostname, ip })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            updateNotification(notificationId, `✅ Pagalba sėkmingai perkeliama į ${hostname}, bus perkelta minutės bėgyje`, 'success');
        } else {
            updateNotification(notificationId, `❌ Klaida: ${data.error}`, 'error');
        }
    } catch (error) {
        updateNotification(notificationId, `❌ Nepavyko perkelti: ${error.message}`, 'error');
    }
}

function showPersistentNotification(id, message, type = 'info') {
    const colors = { 'info': '#3b82f6', 'success': '#10b981', 'error': '#ef4444', 'loading': '#fbbf24' };
    const notification = document.createElement('div');
    notification.id = `notification-${id}`;
    notification.style.cssText = `position: fixed; top: 20px; right: 20px; background: ${colors[type]}; color: white; padding: 16px 24px; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.2); z-index: 10000; font-weight: 600; animation: slideIn 0.3s ease; display: flex; align-items: center; gap: 12px; min-width: 300px;`;
    
    if (type === 'loading') {
        notification.innerHTML = `<div style="width: 20px; height: 20px; border: 3px solid rgba(255,255,255,0.3); border-top-color: white; border-radius: 50%; animation: spin 0.8s linear infinite;"></div><span>${message}</span>`;
    } else {
        notification.innerHTML = `<span>${message}</span>`;
    }
    
    document.body.appendChild(notification);
    if (type === 'success' || type === 'error') {
        setTimeout(() => { notification.style.animation = 'slideOut 0.3s ease'; setTimeout(() => notification.remove(), 300); }, 5000);
    }
}

function updateNotification(id, message, type) {
    const notification = document.getElementById(`notification-${id}`);
    if (!notification) return;
    const colors = { 'info': '#3b82f6', 'success': '#10b981', 'error': '#ef4444', 'loading': '#fbbf24' };
    notification.style.background = colors[type];
    notification.innerHTML = `<span>${message}</span>`;
    setTimeout(() => { notification.style.animation = 'slideOut 0.3s ease'; setTimeout(() => notification.remove(), 300); }, 5000);
}

const helpStyle = document.createElement('style');
helpStyle.textContent = `@keyframes spin { to { transform: rotate(360deg); } }`;
document.head.appendChild(helpStyle);

// Custom Function 1 - Ijungti reklamas (Start Ads)
async function customFunction1(hostname, ip) {
    showNotification(`Paleidžiamos reklamos ${hostname}...`, 'info');
    
    try {
        const response = await fetch('/api/start-ads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                hostname: hostname,
                ip: ip
            })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            showNotification(`✅ Reklamos paleistos ${hostname}`, 'success');
        } else {
            showNotification(`❌ Klaida: ${data.error}`, 'error');
        }
    } catch (error) {
        showNotification(`❌ Nepavyko paleisti reklamų`, 'error');
    }
}

// Custom Function 2 - Replace with your PsExec command
async function customFunction2(hostname, ip) {
    showNotification(`Vykdoma funkcija 2 ${hostname}...`, 'info');
    
    try {
        const response = await fetch('/api/remote-command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                hostname: hostname,
                ip: ip,
                command: 'echo "Replace this with your command"'  // <-- PAKEISK ČIA
            })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            showNotification(`✅ Funkcija 2 įvykdyta ${hostname}`, 'success');
        } else {
            showNotification(`❌ Klaida: ${data.error}`, 'error');
        }
    } catch (error) {
        showNotification(`❌ Nepavyko įvykdyti funkcijos`, 'error');
    }
}

window.updateHelp = updateHelp;
window.customFunction1 = customFunction1;
window.customFunction2 = customFunction2;

window.killMonitors = killMonitors;
window.restartSpooler = restartSpooler;
window.openRemoteCMD = openRemoteCMD;
window.sendCMDCommand = sendCMDCommand;
window.toggleTheme = toggleTheme;

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (currentSessionId) {
        navigator.sendBeacon(`/api/cleanup/${currentSessionId}`, new Blob([JSON.stringify({})], {type: 'application/json'}));
    }
});