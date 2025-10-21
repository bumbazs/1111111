/**
 * Biuro Darbuotojai Plugin
 */

let officeEmployees = [];
let filteredEmployees = [];

// Activation function
window.activate_biuro_darbuotojai = function() {
    console.log('Activating Biuro Darbuotojai...');
    
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Show this plugin's view
    let view = document.getElementById('biuro_darbuotojai_View');
    if (!view) {
        view = document.createElement('div');
        view.id = 'biuro_darbuotojai_View';
        view.className = 'view plugin-view';
        view.innerHTML = `
            <div class="biuro-darbuotojai-container">
                <h1 class="biuro-darbuotojai-title">👥 Biuro Darbuotojai</h1>
                
                <div class="search-bar">
                    <input type="text" id="officeSearch" placeholder="Ieškoti pagal vardą..." />
                </div>
                
                <div id="employeesList" class="employees-list">
                    <div class="loading-spinner">
                        <div class="spinner"></div>
                        <p>Kraunami darbuotojai...</p>
                    </div>
                </div>
            </div>
        `;
        document.querySelector('.app-main').appendChild(view);
        
        // Load employees
        loadEmployees();
        
        // Setup search
        setTimeout(() => {
            const searchInput = document.getElementById('officeSearch');
            if (searchInput) {
                searchInput.addEventListener('input', (e) => {
                    filterEmployees(e.target.value);
                });
            }
        }, 100);
    }
    
    view.classList.add('active');
};

async function loadEmployees() {
    try {
        const response = await fetch('/plugins/biuro_darbuotojai/api/employees');
        const data = await response.json();
        
        if (data.ok) {
            officeEmployees = data.employees;
            filteredEmployees = [...officeEmployees];
            renderEmployees();
        } else {
            showError(data.error || 'Nepavyko užkrauti darbuotojų');
        }
    } catch (error) {
        console.error('Error loading employees:', error);
        showError('Serverio klaida: ' + error.message);
    }
}

function filterEmployees(query) {
    const searchTerm = query.toLowerCase().trim();
    
    if (!searchTerm) {
        filteredEmployees = [...officeEmployees];
    } else {
        filteredEmployees = officeEmployees.filter(emp => 
            emp.full_name.toLowerCase().includes(searchTerm) ||
            emp.user_name.toLowerCase().includes(searchTerm) ||
            emp.computer_name.toLowerCase().includes(searchTerm)
        );
    }
    
    renderEmployees();
}

function renderEmployees() {
    const container = document.getElementById('employeesList');
    if (!container) return;
    
    if (filteredEmployees.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <svg width="64" height="64" fill="currentColor" viewBox="0 0 16 16" style="opacity: 0.3; margin-bottom: 1rem;">
                    <path d="M11 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/>
                    <path fill-rule="evenodd" d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm8-7a7 7 0 0 0-5.468 11.37C3.242 11.226 4.805 10 8 10s4.757 1.225 5.468 2.37A7 7 0 0 0 8 1z"/>
                </svg>
                <h3>Darbuotojų nerasta</h3>
                <p>Pabandykite pakeisti paieškos kriterijus</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = filteredEmployees.map(emp => `
        <div class="employee-card" data-employee='${JSON.stringify(emp).replace(/'/g, "&apos;")}'>
            <div class="employee-info">
                <div class="employee-avatar">
                    ${getInitials(emp.full_name)}
                </div>
                <div class="employee-details">
                    <h3 class="employee-name">${emp.full_name}</h3>
                    <div class="employee-meta">
                        <span class="meta-item">
                            <svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
                                <path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V4Zm2-1a1 1 0 0 0-1 1v.217l7 4.2 7-4.2V4a1 1 0 0 0-1-1H2Zm13 2.383-4.708 2.825L15 11.105V5.383Zm-.034 6.876-5.64-3.471L8 9.583l-1.326-.795-5.64 3.47A1 1 0 0 0 2 13h12a1 1 0 0 0 .966-.741ZM1 11.105l4.708-2.897L1 5.383v5.722Z"/>
                            </svg>
                            ${emp.user_name}
                        </span>
                        <span class="meta-item">
                            <svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
                                <path d="M0 1.5A.5.5 0 0 1 .5 1H2a.5.5 0 0 1 .485.379L2.89 3H14.5a.5.5 0 0 1 .491.592l-1.5 8A.5.5 0 0 1 13 12H4a.5.5 0 0 1-.491-.408L2.01 3.607 1.61 2H.5a.5.5 0 0 1-.5-.5zM5 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-7 1a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>
                            </svg>
                            ${emp.computer_name}
                        </span>
                        <span class="meta-item">
                            <svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
                                <path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8zm7.5-6.923c-.67.204-1.335.82-1.887 1.855-.173.324-.33.682-.468 1.068C5.145 4 5.145 4 5.145 4H7.5V1.077zM4.09 4a9.267 9.267 0 0 1 .64-1.539 6.7 6.7 0 0 1 .597-.933A7.025 7.025 0 0 0 2.255 4H4.09zm-.582 3.5c.03-.877.138-1.718.312-2.5H1.674a6.958 6.958 0 0 0-.656 2.5h2.49zM4.847 5a12.5 12.5 0 0 0-.338 2.5H7.5V5H4.847zM8.5 5v2.5h2.99a12.495 12.495 0 0 0-.337-2.5H8.5zM4.51 8.5a12.5 12.5 0 0 0 .337 2.5H7.5V8.5H4.51zm3.99 0V11h2.653c.187-.765.306-1.608.338-2.5H8.5zM5.145 12c.138.386.295.744.468 1.068.552 1.035 1.218 1.65 1.887 1.855V12H5.145zm.182 2.472a6.696 6.696 0 0 1-.597-.933A9.268 9.268 0 0 1 4.09 12H2.255a7.024 7.024 0 0 0 3.072 2.472zM3.82 11a13.652 13.652 0 0 1-.312-2.5h-2.49c.062.89.291 1.733.656 2.5H3.82zm6.853 3.472A7.024 7.024 0 0 0 13.745 12H11.91a9.27 9.27 0 0 1-.64 1.539 6.688 6.688 0 0 1-.597.933zM8.5 12v2.923c.67-.204 1.335-.82 1.887-1.855.173-.324.33-.682.468-1.068H8.5zm3.68-1h2.146c.365-.767.594-1.61.656-2.5h-2.49a13.65 13.65 0 0 1-.312 2.5zm2.802-3.5a6.959 6.959 0 0 0-.656-2.5H12.18c.174.782.282 1.623.312 2.5h2.49zM11.27 2.461c.247.464.462.98.64 1.539h1.835a7.024 7.024 0 0 0-3.072-2.472c.218.284.418.598.597.933zM10.855 4a7.966 7.966 0 0 0-.468-1.068C9.835 1.897 9.17 1.282 8.5 1.077V4h2.355z"/>
                            </svg>
                            ${emp.ip_address}
                        </span>
                    </div>
                </div>
            </div>
            <div class="employee-actions">
                <button class="btn-connect" onclick="connectToEmployee('${emp.ip_address}', '${emp.computer_name}', '${emp.full_name}')">
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                        <path d="M0 5a2 2 0 0 1 2-2h7.5a2 2 0 0 1 1.983 1.738l3.11-1.382A1 1 0 0 1 16 4.269v7.462a1 1 0 0 1-1.406.913l-3.111-1.382A2 2 0 0 1 9.5 13H2a2 2 0 0 1-2-2V5z"/>
                    </svg>
                    Prisijungti
                </button>
            </div>
        </div>
    `).join('');
}

function getInitials(fullName) {
    const parts = fullName.split(' ');
    if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return fullName.substring(0, 2).toUpperCase();
}

window.connectToEmployee = async function(ip, computerName, fullName) {
    if (!ip) {
        if (window.showNotification) {
            window.showNotification('IP adresas nenurodytas', 'error');
        }
        return;
    }
    
    if (window.showNotification) {
        window.showNotification(`Jungiamasi prie ${fullName}...`, 'info');
    }
    
    try {
        const response = await fetch('/api/vnc/connect', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                hostname: computerName,
                ip: ip
            })
        });
        
        const data = await response.json();
        
        if (data.ok) {
            if (window.showNotification) {
                window.showNotification(`✅ Prijungta prie ${fullName}`, 'success');
            }
        } else {
            if (window.showNotification) {
                window.showNotification(`❌ Klaida: ${data.error}`, 'error');
            }
        }
    } catch (error) {
        console.error('VNC connection failed:', error);
        if (window.showNotification) {
            window.showNotification('❌ Nepavyko prisijungti', 'error');
        }
    }
};

function showError(message) {
    const container = document.getElementById('employeesList');
    if (container) {
        container.innerHTML = `
            <div class="error-state">
                <svg width="64" height="64" fill="currentColor" viewBox="0 0 16 16" style="color: #ef4444; margin-bottom: 1rem;">
                    <path d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>
                </svg>
                <h3>Klaida</h3>
                <p>${message}</p>
                <button class="btn-retry" onclick="window.activate_biuro_darbuotojai()">
                    Bandyti dar kartą
                </button>
            </div>
        `;
    }
}

console.log('✅ Biuro Darbuotojai plugin loaded');