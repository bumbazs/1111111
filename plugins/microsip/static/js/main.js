/**
 * AutoMicrosip Plugin - plugins/microsip/static/js/main.js
 * 
 * Automatically detects incoming calls from MicroSIP and offers to scan the pharmacy
 */

let callCheckInterval = null;
let lastCallId = null;
let callNotificationTimeout = null;
let incomingCallBanner = null;

// Plugin activation (not needed as it runs in background)
window.activate_microsip = function() {
    console.log('AutoMicrosip plugin activated (background service)');
};

// Start monitoring for incoming calls when page loads
function startCallMonitoring() {
    // Check for incoming calls every 2 seconds
    callCheckInterval = setInterval(checkForIncomingCall, 2000);
    console.log('✅ AutoMicrosip: Started monitoring for incoming calls');
}

// Stop monitoring
function stopCallMonitoring() {
    if (callCheckInterval) {
        clearInterval(callCheckInterval);
        callCheckInterval = null;
    }
    console.log('⏹️ AutoMicrosip: Stopped monitoring');
}

// Check for incoming calls via API
async function checkForIncomingCall() {
    try {
        const response = await fetch('/plugins/microsip/api/check-call');
        const data = await response.json();
        
        if (data.ok && data.has_call) {
            const callerNumber = data.caller_number;
            
            // Ignore if same call as before
            if (callerNumber === lastCallId) {
                return;
            }
            
            // Only process calls starting with "F"
            if (!callerNumber.startsWith('F') && !callerNumber.startsWith('f')) {
                console.log(`AutoMicrosip: Ignoring call from ${callerNumber} (doesn't start with F)`);
                return;
            }
            
            lastCallId = callerNumber;
            handleIncomingCall(callerNumber);
        }
    } catch (error) {
        console.error('AutoMicrosip: Error checking for calls:', error);
    }
}

// Handle incoming call based on current state
function handleIncomingCall(callerNumber) {
    const searchView = document.getElementById('searchView');
    const dashboardView = document.getElementById('dashboardView');
    
    // Clean up caller number (remove spaces, dashes, etc.)
    const pharmacyCode = callerNumber.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    
    console.log(`📞 AutoMicrosip: Incoming call from ${pharmacyCode}`);
    
    // Check if we're in search view (no pharmacy scanned yet)
    if (searchView && searchView.classList.contains('active')) {
        showIncomingCallBanner(pharmacyCode);
    } 
    // If we're in dashboard (pharmacy already scanned)
    else if (dashboardView && dashboardView.classList.contains('active')) {
        showIncomingCallNotification(pharmacyCode);
    }
}

// Show banner under search box (when in search view)
function showIncomingCallBanner(pharmacyCode) {
    // Remove existing banner if any
    removeIncomingCallBanner();
    
    const searchCard = document.querySelector('.search-card');
    if (!searchCard) return;
    
    const banner = document.createElement('div');
    banner.id = 'incomingCallBanner';
    banner.className = 'incoming-call-banner';
    
    banner.innerHTML = `
        <button class="close-btn" onclick="removeIncomingCallBanner()">×</button>
        <div class="call-icon">📞</div>
        <div>
            <div class="call-title">Gaunamas skambutis</div>
            <div class="call-pharmacy">${pharmacyCode}</div>
        </div>
        <button onclick="connectToIncomingCall('${pharmacyCode}')" class="call-btn">
            Jungtis
        </button>
    `;
    
    // Insert AFTER search card (as next sibling)
    searchCard.parentNode.insertBefore(banner, searchCard.nextSibling);
    incomingCallBanner = banner;
    
    // Auto-hide after 15 seconds
    clearTimeout(callNotificationTimeout);
    callNotificationTimeout = setTimeout(() => {
        removeIncomingCallBanner();
    }, 15000);
}

// Show notification at top (when in dashboard view)
function showIncomingCallNotification(pharmacyCode) {
    // Remove any existing notifications
    const existingNotif = document.getElementById('callNotification');
    if (existingNotif) existingNotif.remove();
    
    const notification = document.createElement('div');
    notification.id = 'callNotification';
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: rgba(255, 255, 255, 0.98);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        border: 1px solid rgba(255, 255, 255, 0.3);
        color: #18181b;
        padding: 1.5rem 1.75rem;
        border-radius: 20px;
        box-shadow: 
            0 10px 40px rgba(0, 0, 0, 0.15),
            0 2px 8px rgba(0, 0, 0, 0.1),
            inset 0 1px 0 rgba(255, 255, 255, 0.8);
        z-index: 10000;
        min-width: 340px;
        animation: slideIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    `;
    
    notification.innerHTML = `
        <button onclick="this.parentElement.remove(); clearTimeout(window.callNotificationTimeout);" style="
            position: absolute;
            top: 0.875rem;
            right: 0.875rem;
            width: 30px;
            height: 30px;
            background: rgba(113, 113, 122, 0.1);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(113, 113, 122, 0.2);
            border-radius: 50%;
            cursor: pointer;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 18px;
            color: #71717a;
            transition: all 0.2s;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
        " onmouseover="this.style.background='rgba(113,113,122,0.2)'; this.style.transform='scale(1.1)'" 
           onmouseout="this.style.background='rgba(113,113,122,0.1)'; this.style.transform='scale(1)'">
            ×
        </button>
        <div style="display: flex; align-items: center; gap: 1.25rem; margin-bottom: 1.25rem;">
            <div style="
                width: 56px;
                height: 56px;
                background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 32px;
                box-shadow: 
                    0 4px 12px rgba(59, 130, 246, 0.2),
                    inset 0 2px 0 rgba(255, 255, 255, 0.5);
                flex-shrink: 0;
            ">📞</div>
            <div style="flex: 1; min-width: 0;">
                <div style="font-size: 17px; font-weight: 800; margin-bottom: 0.25rem; color: #18181b;">
                    Gaunamas skambutis
                </div>
                <div style="
                    font-size: 15px;
                    font-weight: 700;
                    color: #3b82f6;
                    background: rgba(59, 130, 246, 0.1);
                    padding: 0.25rem 0.75rem;
                    border-radius: 6px;
                    display: inline-block;
                ">
                    ${pharmacyCode}
                </div>
            </div>
        </div>
        <button onclick="scanIncomingCall('${pharmacyCode}')" style="
            width: 100%;
            padding: 13px 22px;
            font-size: 15px;
            font-weight: 700;
            background: #ffffff;
            color: #18181b;
            border: 1px solid rgba(0, 0, 0, 0.08);
            border-radius: 12px;
            cursor: pointer;
            transition: all 0.3s;
            box-shadow: 
                0 4px 12px rgba(0, 0, 0, 0.15),
                0 2px 4px rgba(0, 0, 0, 0.08),
                inset 0 1px 0 rgba(255, 255, 255, 0.5);
        " onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 6px 16px rgba(0, 0, 0, 0.2), 0 2px 4px rgba(0, 0, 0, 0.1)'"
           onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.08)'">
            Skenuoti
        </button>
    `;
    
    document.body.appendChild(notification);
    
    // Auto-hide after 15 seconds
    clearTimeout(callNotificationTimeout);
    window.callNotificationTimeout = setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 15000);
}

// Connect to pharmacy from incoming call (search view)
window.connectToIncomingCall = function(pharmacyCode) {
    removeIncomingCallBanner();
    
    // Fill search input and trigger search
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.value = pharmacyCode;
    }
    
    // Trigger the main search function
    if (window.performSearch) {
        window.performSearch();
    } else {
        // Fallback: click the search button
        const searchBtn = document.getElementById('searchBtn');
        if (searchBtn) {
            searchBtn.click();
        }
    }
    
    console.log(`✅ AutoMicrosip: Connecting to ${pharmacyCode}`);
};

// Scan new pharmacy from notification (dashboard view)
window.scanIncomingCall = function(pharmacyCode) {
    // Remove notification
    const notif = document.getElementById('callNotification');
    if (notif) notif.remove();
    
    // Fill search input
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.value = pharmacyCode;
    }
    
    // Cleanup current session first
    if (window.currentSessionId) {
        fetch(`/api/cleanup/${window.currentSessionId}`, {
            method: 'POST'
        }).catch(err => console.error('Cleanup error:', err));
    }
    
    // Trigger search directly without returning to search view
    if (window.performSearch) {
        window.performSearch();
    } else {
        // Fallback: use returnToSearch then search
        if (window.returnToSearch) {
            window.returnToSearch();
            setTimeout(() => {
                if (window.performSearch) {
                    window.performSearch();
                } else {
                    const searchBtn = document.getElementById('searchBtn');
                    if (searchBtn) {
                        searchBtn.click();
                    }
                }
            }, 300);
        }
    }
    
    console.log(`✅ AutoMicrosip: Scanning ${pharmacyCode}`);
};

// Remove incoming call banner
window.removeIncomingCallBanner = function() {
    if (incomingCallBanner) {
        incomingCallBanner.style.animation = 'slideOutToBottom 0.3s ease';
        setTimeout(() => {
            if (incomingCallBanner && incomingCallBanner.parentNode) {
                incomingCallBanner.remove();
            }
            incomingCallBanner = null;
        }, 300);
    }
    
    clearTimeout(callNotificationTimeout);
};

// Add minimal additional styles if needed
const style = document.createElement('style');
style.textContent = `
    /* Additional hover effects */
    .incoming-call-banner button:hover,
    #callNotification button:hover {
        transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
`;
document.head.appendChild(style);

// Start monitoring when page loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startCallMonitoring);
} else {
    startCallMonitoring();
}

// Cleanup on page unload
window.addEventListener('beforeunload', stopCallMonitoring);

console.log('✅ AutoMicrosip plugin loaded');