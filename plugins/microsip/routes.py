"""
AutoMicrosip Plugin Routes
Monitors for incoming calls from MicroSIP by watching for "Incoming Call" window
"""
from flask import Blueprint, render_template, jsonify
from pathlib import Path
import json
from datetime import datetime
import threading
import time

# Try to import Windows-specific modules
try:
    import win32gui
    import win32con
    import ctypes
    WINDOWS_API_AVAILABLE = True
except ImportError:
    WINDOWS_API_AVAILABLE = False
    print("⚠️ AutoMicrosip: pywin32 not installed. Run: pip install pywin32")

microsip_bp = Blueprint('microsip', __name__, 
                       url_prefix='/plugins/microsip',
                       static_folder='static',
                       template_folder='templates')

# Global state
monitoring_active = False
monitor_thread = None
current_call = None
last_caller_number = None

def get_window_text(hwnd):
    """Get text from a window handle"""
    try:
        length = win32gui.SendMessage(hwnd, win32con.WM_GETTEXTLENGTH, 0, 0)
        if length == 0:
            return ""
        
        buffer = ctypes.create_unicode_buffer(length + 1)
        win32gui.SendMessage(hwnd, win32con.WM_GETTEXT, length + 1, buffer)
        return buffer.value
    except Exception:
        return ""

def find_edit_control(parent_hwnd):
    """Find Edit control (text field) in the incoming call window"""
    edit_controls = []
    
    def enum_child_callback(hwnd, _):
        try:
            class_name = win32gui.GetClassName(hwnd)
            if class_name == "Edit":
                edit_controls.append(hwnd)
        except:
            pass
        return True
    
    try:
        win32gui.EnumChildWindows(parent_hwnd, enum_child_callback, None)
        if edit_controls:
            return edit_controls[0]
    except Exception:
        pass
    
    return None

def get_caller_from_window(hwnd):
    """Extract caller number/name from incoming call window"""
    try:
        # Try Edit control first
        edit_hwnd = find_edit_control(hwnd)
        if edit_hwnd:
            caller_text = get_window_text(edit_hwnd)
            if caller_text:
                return caller_text.strip()
        
        # Fallback: enumerate all child controls
        static_texts = []
        
        def enum_callback(child_hwnd, _):
            try:
                class_name = win32gui.GetClassName(child_hwnd)
                if class_name in ["Static", "Edit"]:
                    text = get_window_text(child_hwnd)
                    if text and len(text) > 0:
                        static_texts.append(text)
            except:
                pass
            return True
        
        win32gui.EnumChildWindows(hwnd, enum_callback, None)
        
        # Look for text starting with 'F' (pharmacy code)
        for text in static_texts:
            text = text.strip()
            if text and (text.startswith('F') or text.startswith('f')):
                return text
        
        # Return first non-empty text
        if static_texts:
            return static_texts[0].strip()
            
    except Exception as e:
        print(f"Error getting caller info: {e}")
    
    return None

def monitor_microsip_windows():
    """Background thread that monitors for MicroSIP incoming call windows"""
    global monitoring_active, current_call, last_caller_number
    
    print("✅ AutoMicrosip: Started monitoring for incoming calls")
    
    while monitoring_active:
        try:
            # Find "Incoming Call" window
            hwnd = win32gui.FindWindow(None, "Incoming Call")
            
            if hwnd:
                # Window exists - incoming call!
                caller_number = get_caller_from_window(hwnd)
                
                if caller_number and caller_number != last_caller_number:
                    # New call detected
                    last_caller_number = caller_number
                    current_call = {
                        'caller_number': caller_number,
                        'timestamp': datetime.now().isoformat(),
                        'detected_at': time.time()
                    }
                    
                    print(f"📞 AutoMicrosip: Incoming call from {caller_number}")
            else:
                # No incoming call window
                if last_caller_number:
                    # Call was ended
                    print(f"📞 AutoMicrosip: Call ended from {last_caller_number}")
                    last_caller_number = None
            
            time.sleep(1)  # Check every second
            
        except Exception as e:
            print(f"❌ AutoMicrosip monitor error: {e}")
            time.sleep(5)  # Wait longer on error
    
    print("⏹️ AutoMicrosip: Stopped monitoring")

def start_monitoring():
    """Start the background monitoring thread"""
    global monitoring_active, monitor_thread
    
    if not WINDOWS_API_AVAILABLE:
        print("❌ AutoMicrosip: Cannot start - pywin32 not installed")
        return False
    
    if monitoring_active:
        print("⚠️ AutoMicrosip: Already monitoring")
        return True
    
    monitoring_active = True
    monitor_thread = threading.Thread(target=monitor_microsip_windows, daemon=True)
    monitor_thread.start()
    return True

def stop_monitoring():
    """Stop the background monitoring thread"""
    global monitoring_active
    monitoring_active = False

# Start monitoring when blueprint is registered
if WINDOWS_API_AVAILABLE:
    start_monitoring()
else:
    print("⚠️ AutoMicrosip: Install pywin32 to enable automatic call detection")
    print("   Run: pip install pywin32")

@microsip_bp.route('/')
def index():
    """Plugin control panel"""
    return render_template('microsip/control.html')

@microsip_bp.route('/api/check-call')
def check_call():
    """
    Check if there's an incoming call
    Frontend polls this endpoint every 2 seconds
    """
    global current_call
    
    try:
        if current_call:
            # Check if call is recent (within last 30 seconds)
            age = time.time() - current_call.get('detected_at', 0)
            if age < 30:
                return jsonify({
                    "ok": True,
                    "has_call": True,
                    "caller_number": current_call['caller_number'],
                    "timestamp": current_call['timestamp']
                })
        
        # No active call
        return jsonify({
            "ok": True,
            "has_call": False
        })
        
    except Exception as e:
        print(f"❌ Error in check_call: {e}")
        return jsonify({
            "ok": False,
            "has_call": False,
            "error": str(e)
        })

@microsip_bp.route('/api/simulate-call/<pharmacy_code>', methods=['POST'])
def simulate_call(pharmacy_code):
    """
    DEMO: Simulate an incoming call for testing
    """
    global current_call
    
    try:
        current_call = {
            'caller_number': pharmacy_code,
            'timestamp': datetime.now().isoformat(),
            'detected_at': time.time()
        }
        
        print(f"📞 AutoMicrosip: SIMULATED call from {pharmacy_code}")
        
        return jsonify({
            "ok": True,
            "message": f"Simulated call from {pharmacy_code}"
        })
            
    except Exception as e:
        print(f"Error simulating call: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@microsip_bp.route('/api/status')
def status():
    """Check monitoring status"""
    return jsonify({
        "ok": True,
        "monitoring_active": monitoring_active,
        "windows_api_available": WINDOWS_API_AVAILABLE,
        "current_call": current_call,
        "last_caller": last_caller_number,
        "info": "Automatically monitoring MicroSIP 'Incoming Call' windows" if WINDOWS_API_AVAILABLE else "Install pywin32 for automatic monitoring"
    })

@microsip_bp.route('/api/clear-call', methods=['POST'])
def clear_call():
    """Clear the current call"""
    global current_call
    current_call = None
    
    return jsonify({
        "ok": True,
        "message": "Call cleared"
    })