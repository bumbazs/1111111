"""
Flask serveris - IT Dashboard with WordPress Integration & Cache
"""
from flask import Flask, render_template, request, jsonify, send_from_directory
from pathlib import Path
import asyncio
import threading
import uuid
from datetime import datetime
import requests
import time
import subprocess
from openai import OpenAI

from modules import ExcelReader, ScreenshotCapture, PingMonitor, ProcessChecker
from config import NETWORK, VNC, FILES, WORDPRESS


app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key-here'

# Moduliai
excel_reader = ExcelReader(FILES["excel_file"])
screenshot_capture = ScreenshotCapture(
    vncsnapshot_exe=VNC["snapshot_exe"],
    password_file=VNC["password_file"],
    screenshot_dir=FILES["screenshot_dir"],
    timeout=NETWORK["screenshot_timeout"],
)
process_checker = ProcessChecker(psexec_path=r"C:\psexec\PsExec.exe")

# Active sessions
active_sessions = {}
sessions_lock = threading.Lock()

# Cache for pharmacy data
pharmacy_cache = {}
cache_lock = threading.Lock()

def load_pharmacy_cache():
    """Load all pharmacies into cache from WordPress API"""
    global pharmacy_cache
    
    try:
        username = WORDPRESS.get('username', 'dovydas.bumbulis')
        password = WORDPRESS.get('password', 'Naujakuriu22')
        
        print("🔄 Loading pharmacy cache from WordPress...")
        
        all_pharmacies = []
        page = 1
        per_page = 100
        
        while True:
            url = f"{WORDPRESS['api_url']}?per_page={per_page}&page={page}"
            response = requests.get(
                url,
                auth=(username, password),
                timeout=10
            )
            
            if response.status_code == 200:
                data = response.json()
                if not data:
                    break
                
                all_pharmacies.extend(data)
                print(f"   ✓ Page {page}: {len(data)} pharmacies")
                
                if len(data) < per_page:
                    break
                    
                page += 1
            else:
                print(f"⚠️ Failed to load page {page}: {response.status_code}")
                break
        
        # Build cache
        new_cache = {}
        for item in all_pharmacies:
            title = item.get('title', {}).get('rendered', '')
            slug = item.get('slug', '')
            
            if title:
                new_cache[title] = item
            if slug:
                new_cache[slug] = item
        
        with cache_lock:
            pharmacy_cache = new_cache
        
        print(f"✅ Cached {len(all_pharmacies)} pharmacies")
        return True
        
    except Exception as e:
        print(f"💥 Cache loading error: {e}")
        import traceback
        traceback.print_exc()
        return False

def auto_refresh_cache():
    """Auto-refresh cache every 30 minutes"""
    while True:
        time.sleep(1800)
        print("🔄 Auto-refreshing pharmacy cache...")
        load_pharmacy_cache()

# Load cache on startup
load_pharmacy_cache()

# Start auto-refresh thread
cache_refresh_thread = threading.Thread(target=auto_refresh_cache, daemon=True)
cache_refresh_thread.start()

def get_pharmacy_info_from_wordpress(pharmacy_code: str):
    """Gauna vaistinės informaciją iš cache"""
    try:
        code = pharmacy_code.replace('F', '').replace('f', '')
        
        with cache_lock:
            pharmacy = pharmacy_cache.get(code)
        
        if pharmacy:
            meta = pharmacy.get('meta_fields', {})
            title = pharmacy.get('title', {}).get('rendered', code)
            print(f"✅ Found in cache: {title}")
            
            return {
                'pharmacy_code': title,
                'adresas': meta.get('adresas', 'N/A'),
                'telefonas': meta.get('telefono_numeris', 'N/A'),
                'darbo_laikas_i_v': meta.get('darbo_laikas_i_v', 'N/A'),
                'darbo_laikas_vi': meta.get('darbo_laikas_vi', 'N/A'),
                'darbo_laikas_vii': meta.get('darbo_laikas_vii', 'N/A'),
                'wordpress_url': f"{WORDPRESS['base_url']}{code}/"
            }
        else:
            print(f"⚠️ Not found in cache: {code}")
            
    except Exception as e:
        print(f"💥 Exception getting pharmacy info: {e}")
    
    return {
        'pharmacy_code': pharmacy_code,
        'adresas': 'N/A',
        'telefonas': 'N/A',
        'darbo_laikas_i_v': 'N/A',
        'darbo_laikas_vi': 'N/A',
        'darbo_laikas_vii': 'N/A',
        'wordpress_url': f"{WORDPRESS['base_url']}{pharmacy_code}/"
    }

@app.route("/")
def index():
    """Pagrindinis puslapis"""
    return render_template("index.html")

@app.route("/api/search", methods=["POST"])
def api_search():
    """Paieškos API endpoint"""
    data = request.get_json()
    query = data.get("query", "").strip()
    
    if not query:
        return jsonify({"ok": False, "error": "Įrašykite vaistinės kodą"}), 400
    
    if not excel_reader.load_data():
        return jsonify({"ok": False, "error": "Nepavyko užkrauti Excel failo"}), 500
    
    computers = excel_reader.search_pharmacy(query)
    
    if not computers:
        return jsonify({"ok": False, "error": f"Nerasta kompiuterių vaistinėje {query}"}), 404
    
    pharmacy_info = get_pharmacy_info_from_wordpress(query)
    
    session_id = str(uuid.uuid4())
    
    with sessions_lock:
        screenshot_capture.cleanup_all()
        
        monitor = PingMonitor(
            interval=NETWORK["ping_interval"],
            timeout=NETWORK["ping_timeout"],
        )
        
        for computer in computers:
            monitor.add_host(computer["hostname"], computer["ip"])
        
        monitor.start()
        
        active_sessions[session_id] = {
            "computers": computers,
            "monitor": monitor,
            "screenshots": {},
            "created_at": datetime.now(),
            "pharmacy_info": pharmacy_info,
        }
    
    threading.Thread(
        target=_capture_screenshots_sync,
        args=(session_id,),
        daemon=True
    ).start()
    
    return jsonify({
        "ok": True,
        "session_id": session_id,
        "computers": computers,
        "pharmacy_info": pharmacy_info,
    })

@app.route("/api/status/<session_id>", methods=["GET"])
def api_status(session_id):
    """Grąžina session būseną (ping, screenshot)"""
    with sessions_lock:
        session = active_sessions.get(session_id)
        
        if not session:
            return jsonify({"ok": False, "error": "Session not found"}), 404
        
        monitor = session["monitor"]
        screenshots = session["screenshots"]
        
        statuses = monitor.get_all_statuses()
        
        for ip, status_data in statuses.items():
            status_data["screenshot"] = screenshots.get(ip)
        
        return jsonify({
            "ok": True,
            "statuses": statuses,
        })

@app.route("/api/processes/<session_id>/<ip>", methods=["GET"])
def api_processes(session_id, ip):
    """Tikrina procesus konkrečiam kompiuteriui"""
    with sessions_lock:
        session = active_sessions.get(session_id)
        
        if not session:
            return jsonify({"ok": False, "error": "Session not found"}), 404
        
        computer = None
        for comp in session["computers"]:
            if comp["ip"] == ip:
                computer = comp
                break
        
        if not computer:
            return jsonify({"ok": False, "error": "Computer not found"}), 404
    
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    processes = loop.run_until_complete(process_checker.check_processes(computer["hostname"], ip))
    loop.close()
    
    return jsonify({
        "ok": True,
        "processes": processes
    })

@app.route("/api/cleanup/<session_id>", methods=["POST"])
def api_cleanup(session_id):
    """Išvalo session"""
    with sessions_lock:
        session = active_sessions.get(session_id)
        
        if session:
            monitor = session["monitor"]
            monitor.stop()
            
            for filename in session["screenshots"].values():
                if filename:
                    screenshot_capture.cleanup_screenshot(filename)
            
            del active_sessions[session_id]
    
    return jsonify({"ok": True})

@app.route("/api/refresh-cache", methods=["POST"])
def api_refresh_cache():
    """Manually refresh WordPress cache"""
    success = load_pharmacy_cache()
    return jsonify({
        "ok": success,
        "message": "Cache refreshed successfully" if success else "Failed to refresh cache"
    })

@app.route("/api/vnc/connect", methods=["POST"])
def api_vnc_connect():
    """Launch TightVNC viewer"""
    try:
        data = request.get_json()
        hostname = data.get("hostname", "")
        ip = data.get("ip", "")
        
        if not ip:
            return jsonify({"ok": False, "error": "IP address required"}), 400
        
        vnc_viewer_path = r"C:\Program Files\TightVNC\tvnviewer.exe"
        
        if not Path(vnc_viewer_path).exists():
            return jsonify({
                "ok": False, 
                "error": f"TightVNC not found at {vnc_viewer_path}"
            }), 404
        
        vnc_password = "751224"
        arguments = f"-host={ip} -password={vnc_password}"
        
        print(f"🔌 Launching TightVNC for {hostname} ({ip})")
        
        process = subprocess.Popen(
            [vnc_viewer_path] + arguments.split(),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE
        )
        
        return jsonify({
            "ok": True,
            "message": f"Connected to {hostname} ({ip})",
            "pid": process.pid
        })
        
    except Exception as e:
        print(f"💥 VNC connection error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/camera-passwords", methods=["POST"])
def api_camera_passwords():
    """Get camera passwords from remote computer"""
    try:
        data = request.get_json()
        hostname = data.get("hostname", "").strip()
        
        if not hostname:
            return jsonify({"ok": False, "error": "Hostname required"}), 400
        
        psexec_path = r"C:\psexec\psexec.exe"
        if not Path(psexec_path).exists():
            return jsonify({"ok": False, "error": "PsExec not found"}), 404
        
        registry_base = "SOFTWARE\\WOW6432Node\\DlinkViewCam\\MainConsole\\IPCamera\\"
        results = []
        
        print(f"🔍 Checking camera passwords on: {hostname}")
        
        for i in range(8):
            key_path = f"{registry_base}IPCam{i:02d}"
            
            # Build command
            cmd = [
                psexec_path,
                "-s",
                f"\\\\{hostname}",
                "reg",
                "query",
                f"HKLM\\{key_path}",
                "/v",
                "Password"
            ]
            
            print(f"  📹 Checking camera {i+1}...")
            
            try:
                proc = subprocess.run(
                    cmd,
                    capture_output=True,
                    text=True,
                    timeout=15,
                    creationflags=subprocess.CREATE_NO_WINDOW if hasattr(subprocess, 'CREATE_NO_WINDOW') else 0
                )
                
                output = proc.stdout
                
                # Debug output
                print(f"    Exit code: {proc.returncode}")
                if proc.returncode == 0:
                    print(f"    Output: {output[:100]}...")
                
                if proc.returncode == 0 and output:
                    # Parse registry output
                    for line in output.split('\n'):
                        if 'Password' in line and 'REG_SZ' in line:
                            # Split by whitespace and get last part
                            parts = line.split()
                            if len(parts) >= 3:
                                # Find REG_SZ index and get value after it
                                try:
                                    reg_index = parts.index('REG_SZ')
                                    if reg_index + 1 < len(parts):
                                        password = parts[reg_index + 1]
                                        results.append(f"KAMERA {i + 1}: {password}")
                                        print(f"    ✅ Found password: {password}")
                                        break
                                except ValueError:
                                    # REG_SZ not in parts, try last element
                                    password = parts[-1]
                                    results.append(f"KAMERA {i + 1}: {password}")
                                    print(f"    ✅ Found password: {password}")
                                    break
                else:
                    if proc.returncode == 1:
                        print(f"    ⚠️ Camera {i+1} not found in registry")
                    
            except subprocess.TimeoutExpired:
                print(f"    ⏱️ Timeout checking camera {i+1}")
                continue
            except Exception as e:
                print(f"    ❌ Error checking camera {i+1}: {e}")
                continue
        
        if results:
            print(f"✅ Total cameras found: {len(results)}")
            return jsonify({
                "ok": True,
                "results": "\n".join(results)
            })
        else:
            print(f"⚠️ No cameras found on {hostname}")
            return jsonify({
                "ok": True,
                "results": f"Nepavyko rasti kamerų kompiuteryje '{hostname}'.\n\nPatikrinkite:\n- Ar kompiuteris įjungtas ir pasiekiamas\n- Ar įdiegta DlinkViewCam programa\n- Ar kompiuterio pavadinimas teisingas"
            })
            
    except Exception as e:
        print(f"💥 Camera password error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/computers", methods=["GET"])
def api_computers():
    """Return all computers for autocomplete"""
    if not excel_reader.load_data():
        return jsonify({"ok": False, "error": "Failed to load Excel"}), 500
    
    # Get all computers with PAJAM or VEDEJA in hostname
    all_computers = []
    if excel_reader.df is not None:
        for _, row in excel_reader.df.iterrows():
            hostname = str(row.iloc[0]) if len(row) > 0 else ""
            if 'PAJAM' in hostname.upper() or 'VEDEJA' in hostname.upper():
                all_computers.append(hostname)
    
    return jsonify({
        "ok": True,
        "computers": all_computers
    })

@app.route("/screenshots/<filename>")
def serve_screenshot(filename):
    """Grąžina screenshot failą"""
    return send_from_directory(FILES["screenshot_dir"], filename)

def _capture_screenshots_sync(session_id: str):
    """Užfiksuoja screenshot'us (sync wrapper for async)"""
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    loop.run_until_complete(_capture_screenshots_async(session_id))
    loop.close()

async def _capture_screenshots_async(session_id: str):
    """Užfiksuoja visų kompiuterių screenshot'us"""
    with sessions_lock:
        session = active_sessions.get(session_id)
        if not session:
            return
        
        computers = session["computers"]
    
    tasks = []
    for computer in computers:
        task = _capture_one_screenshot(session_id, computer)
        tasks.append(task)
    
    await asyncio.gather(*tasks)

async def _capture_one_screenshot(session_id: str, computer: dict):
    """Užfiksuoja vieno kompiuterio screenshot"""
    hostname = computer["hostname"]
    ip = computer["ip"]
    
    filename = await screenshot_capture.capture(
        hostname=hostname,
        ip=ip,
        port=VNC["port"],
    )
    
    if filename:
        with sessions_lock:
            session = active_sessions.get(session_id)
            if session:
                session["screenshots"][ip] = filename

def cleanup_old_sessions():
    """Išvalo senas sessions kas 30 min"""
    while True:
        time.sleep(1800)
        
        with sessions_lock:
            now = datetime.now()
            to_remove = []
            
            for session_id, session in active_sessions.items():
                age = (now - session["created_at"]).total_seconds()
                if age > 3600:
                    session["monitor"].stop()
                    for filename in session["screenshots"].values():
                        if filename:
                            screenshot_capture.cleanup_screenshot(filename)
                    to_remove.append(session_id)
            
            for session_id in to_remove:
                del active_sessions[session_id]

cleanup_thread = threading.Thread(target=cleanup_old_sessions, daemon=True)
cleanup_thread.start()

"""
Plugin API Routes - Add these to your app.py
"""
import json
import os
import shutil

# Plugin storage file
PLUGINS_FILE = "plugins_config.json"

def load_plugins_config():
    """Load plugins configuration from file"""
    if os.path.exists(PLUGINS_FILE):
        with open(PLUGINS_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return []

def save_plugins_config(plugins):
    """Save plugins configuration to file"""
    with open(PLUGINS_FILE, 'w', encoding='utf-8') as f:
        json.dump(plugins, f, indent=2, ensure_ascii=False)

@app.route("/api/plugins/list", methods=["GET"])
def api_plugins_list():
    """Get list of all plugins"""
    try:
        plugins = load_plugins_config()
        return jsonify({
            "ok": True,
            "plugins": plugins
        })
    except Exception as e:
        print(f"Error loading plugins: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

# Pakeiskite esamus plugin API route'us app.py faile šiais:

@app.route("/api/plugins/create", methods=["POST"])
def api_plugins_create():
    """Create a new plugin"""
    try:
        data = request.get_json()
        plugin_id = data.get('id', '').strip()
        plugin_name = data.get('name', '').strip()
        plugin_icon = data.get('icon', '📦').strip()
        plugin_description = data.get('description', '').strip()
        show_in_sidebar = data.get('show_in_sidebar', True)
        
        if not plugin_id or not plugin_name:
            return jsonify({
                "ok": False,
                "error": "ID ir pavadinimas privalomi"
            }), 400
        
        # Load existing plugins
        plugins = load_plugins_config()
        
        # Check if plugin already exists
        if any(p['id'] == plugin_id for p in plugins):
            return jsonify({
                "ok": False,
                "error": f"Plugin su ID '{plugin_id}' jau egzistuoja"
            }), 400
        
        # Create plugin directory structure
        plugin_dir = Path(f"plugins/{plugin_id}")
        plugin_dir.mkdir(parents=True, exist_ok=True)
        
        # Create subdirectories
        (plugin_dir / "static" / "css").mkdir(parents=True, exist_ok=True)
        (plugin_dir / "static" / "js").mkdir(parents=True, exist_ok=True)
        (plugin_dir / "templates").mkdir(parents=True, exist_ok=True)
        
        # Create __init__.py
        init_content = f'''"""
{plugin_name} Plugin
"""

PLUGIN_INFO = {{
    "name": "{plugin_name}",
    "icon": "{plugin_icon}",
    "version": "1.0.0",
    "description": "{plugin_description}",
    "enabled": True,
    "show_in_sidebar": {show_in_sidebar},
    "order": {len(plugins) + 1},
}}
'''
        with open(plugin_dir / "__init__.py", 'w', encoding='utf-8') as f:
            f.write(init_content)
        
        # Create routes.py template
        routes_content = f'''"""
{plugin_name} Routes
"""
from flask import Blueprint, render_template, jsonify

{plugin_id}_bp = Blueprint('{plugin_id}', __name__, 
                          url_prefix='/plugins/{plugin_id}',
                          static_folder='static',
                          template_folder='templates')

@{plugin_id}_bp.route('/')
def index():
    return render_template('{plugin_id}/view.html')

@{plugin_id}_bp.route('/api/data')
def api_data():
    return jsonify({{
        "ok": True,
        "message": "Hello from {plugin_name}!"
    }})
'''
        with open(plugin_dir / "routes.py", 'w', encoding='utf-8') as f:
            f.write(routes_content)
        
        # Create default CSS
        css_content = f'''/* {plugin_name} Styles */

.{plugin_id}-container {{
    padding: 2rem;
    max-width: 1200px;
    margin: 0 auto;
}}

.{plugin_id}-title {{
    font-size: 32px;
    font-weight: 800;
    margin-bottom: 2rem;
}}
'''
        with open(plugin_dir / "static" / "css" / "style.css", 'w', encoding='utf-8') as f:
            f.write(css_content)
        
        # Create default JS
        js_content = f'''/**
 * {plugin_name} JavaScript
 */

// Activation function
window.activate_{plugin_id} = function() {{
    console.log('Activating {plugin_name}...');
    
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {{
        view.classList.remove('active');
    }});
    
    // Show this plugin's view
    let view = document.getElementById('{plugin_id}View');
    if (!view) {{
        view = document.createElement('div');
        view.id = '{plugin_id}View';
        view.className = 'view plugin-view';
        view.innerHTML = `
            <div class="{plugin_id}-container">
                <h1 class="{plugin_id}-title">{plugin_icon} {plugin_name}</h1>
                <p>Plugin veikia! Redaguokite plugins/{plugin_id}/static/js/main.js failą.</p>
            </div>
        `;
        document.querySelector('.app-main').appendChild(view);
    }}
    
    view.classList.add('active');
}};

console.log('✅ {plugin_name} plugin loaded');
'''
        with open(plugin_dir / "static" / "js" / "main.js", 'w', encoding='utf-8') as f:
            f.write(js_content)
        
        # Create default HTML template
        html_content = f'''<!DOCTYPE html>
<html lang="lt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{plugin_name}</title>
</head>
<body>
    <div class="{plugin_id}-container">
        <h1>{plugin_icon} {plugin_name}</h1>
        <p>Čia galite redaguoti savo plugin'o turinį.</p>
    </div>
</body>
</html>
'''
        with open(plugin_dir / "templates" / "view.html", 'w', encoding='utf-8') as f:
            f.write(html_content)
        
        # Add plugin to config
        new_plugin = {
            "id": plugin_id,
            "name": plugin_name,
            "icon": plugin_icon,
            "description": plugin_description,
            "version": "1.0.0",
            "enabled": True,
            "show_in_sidebar": show_in_sidebar,
            "order": len(plugins) + 1,
            "css_file": "style.css",
            "js_file": "main.js",
            "routes": ["/", "/api/data"]
        }
        
        plugins.append(new_plugin)
        save_plugins_config(plugins)
        
        print(f"✅ Created plugin: {plugin_name}")
        
        return jsonify({
            "ok": True,
            "plugin": new_plugin
        })
        
    except Exception as e:
        print(f"Error creating plugin: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/plugins/<plugin_id>/sidebar", methods=["POST"])
def api_plugins_sidebar(plugin_id):
    """Toggle plugin sidebar visibility"""
    try:
        data = request.get_json()
        show_in_sidebar = data.get('show_in_sidebar', True)
        
        plugins = load_plugins_config()
        
        for plugin in plugins:
            if plugin['id'] == plugin_id:
                plugin['show_in_sidebar'] = show_in_sidebar
                save_plugins_config(plugins)
                
                return jsonify({
                    "ok": True,
                    "show_in_sidebar": show_in_sidebar
                })
        
        return jsonify({
            "ok": False,
            "error": "Plugin not found"
        }), 404
        
    except Exception as e:
        print(f"Error toggling sidebar visibility: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500
        
from threading import Thread

@app.route("/api/transfer-pagalba", methods=["POST"])
def api_transfer_pagalba():
    """Transfer pagalba.exe in background"""
    try:
        data = request.get_json()
        hostname = data.get("hostname", "").strip()
        ip = data.get("ip", "").strip()
        
        if not hostname or not ip:
            return jsonify({
                "ok": False,
                "error": "Hostname ir IP privalomi"
            }), 400
        
        # Paleidžiame background thread
        thread = Thread(target=transfer_pagalba_background, args=(hostname, ip))
        thread.daemon = True
        thread.start()
        
        # Iškart grąžiname atsakymą
        return jsonify({
            "ok": True,
            "message": "Perkėlimas pradėtas"
        })
        
    except Exception as e:
        print(f"💥 Transfer error: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

def transfer_pagalba_background(hostname, ip):
    """Background function to transfer file"""
    try:
        username = hostname.split('-')[0] if '-' in hostname else hostname
        source_file = r"\\192.168.0.6\Diskai\IT\Dovis\MICROVNC\PAGALBA NAUJA v2.exe"
        dest_path = f"\\\\{hostname}\\c$\\Users\\{username}\\Desktop"
        dest_file = f"{dest_path}\\PAGALBA NAUJA v2.exe"
        
        print(f"📁 Background transfer to {hostname}")
        
        from pathlib import Path
        Path(dest_path).mkdir(parents=True, exist_ok=True)
        
        import shutil
        shutil.copy2(source_file, dest_file)
        
        print(f"✅ Successfully transferred to {hostname}")
        
    except Exception as e:
        print(f"❌ Background transfer error for {hostname}: {e}")
        
        print(f"📁 Transferring pagalba.exe to {hostname}")
        print(f"   Source: {source_file}")
        print(f"   Destination: {dest_file}")
        
        # Check if source exists
        if not Path(source_file).exists():
            return jsonify({
                "ok": False,
                "error": f"Šaltinio failas nerastas: {source_file}"
            }), 404
        
        # Create destination directory if needed
        try:
            Path(dest_path).mkdir(parents=True, exist_ok=True)
        except Exception as e:
            print(f"⚠️ Could not create directory: {e}")
        
        # Copy file
        try:
            import shutil
            shutil.copy2(source_file, dest_file)
            
            return jsonify({
                "ok": True,
                "message": f"Failas sėkmingai perkeltas į {hostname}"
            })
            
        except PermissionError:
            return jsonify({
                "ok": False,
                "error": f"Prieigos klaida. Patikrinkite, ar turite teises į {hostname}"
            }), 403
        except Exception as e:
            return jsonify({
                "ok": False,
                "error": f"Kopijavimo klaida: {str(e)}"
            }), 500
            
    except Exception as e:
        print(f"💥 Transfer error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500        
        
@app.route("/api/plugins/<plugin_id>/icon", methods=["POST"])
def api_plugins_icon(plugin_id):
    """Update plugin icon"""
    try:
        data = request.get_json()
        new_icon = data.get('icon', '').strip()
        
        if not new_icon:
            return jsonify({
                "ok": False,
                "error": "Icon required"
            }), 400
        
        plugins = load_plugins_config()
        
        for plugin in plugins:
            if plugin['id'] == plugin_id:
                plugin['icon'] = new_icon
                save_plugins_config(plugins)
                
                # Update __init__.py
                init_file = Path(f'plugins/{plugin_id}/__init__.py')
                if init_file.exists():
                    content = init_file.read_text(encoding='utf-8')
                    import re
                    content = re.sub(
                        r'"icon":\s*"[^"]*"',
                        f'"icon": "{new_icon}"',
                        content
                    )
                    init_file.write_text(content, encoding='utf-8')
                
                return jsonify({
                    "ok": True,
                    "icon": new_icon
                })
        
        return jsonify({
            "ok": False,
            "error": "Plugin not found"
        }), 404
        
    except Exception as e:
        print(f"Error updating icon: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/plugins/<plugin_id>/toggle", methods=["POST"])
def api_plugins_toggle(plugin_id):
    """Toggle plugin enabled state"""
    try:
        plugins = load_plugins_config()
        
        for plugin in plugins:
            if plugin['id'] == plugin_id:
                plugin['enabled'] = not plugin['enabled']
                save_plugins_config(plugins)
                
                return jsonify({
                    "ok": True,
                    "enabled": plugin['enabled']
                })
        
        return jsonify({
            "ok": False,
            "error": "Plugin not found"
        }), 404
        
    except Exception as e:
        print(f"Error toggling plugin: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/plugins/<plugin_id>", methods=["DELETE"])
def api_plugins_delete(plugin_id):
    """Delete a plugin"""
    try:
        plugins = load_plugins_config()
        
        # Find and remove plugin from config
        plugins = [p for p in plugins if p['id'] != plugin_id]
        save_plugins_config(plugins)
        
        # Delete plugin directory
        plugin_dir = Path(f"plugins/{plugin_id}")
        if plugin_dir.exists():
            shutil.rmtree(plugin_dir)
        
        print(f"✅ Deleted plugin: {plugin_id}")
        
        return jsonify({
            "ok": True
        })
        
    except Exception as e:
        print(f"Error deleting plugin: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/plugins/<plugin_id>/static/<path:filename>")
def serve_plugin_static(plugin_id, filename):
    """Serve plugin static files"""
    try:
        plugin_dir = Path(f"plugins/{plugin_id}/static")
        return send_from_directory(plugin_dir, filename)
    except Exception as e:
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 404
        
        # Register plugin blueprints
try:
    from plugins.biuro_darbuotojai.routes import biuro_darbuotojai_bp
    app.register_blueprint(biuro_darbuotojai_bp)
    print("✅ Registered blueprint: biuro_darbuotojai")
except Exception as e:
    print(f"⚠️ Could not register biuro_darbuotojai blueprint: {e}")
    
# Install pywin32 if not already installed
# Run in terminal: pip install pywin32

# Register AutoMicrosip plugin blueprint
try:
    from plugins.microsip.routes import microsip_bp
    app.register_blueprint(microsip_bp)
    print("✅ Registered blueprint: microsip (Auto-monitoring MicroSIP)")
except Exception as e:
    print(f"⚠️ Could not register microsip blueprint: {e}")
    
@app.route("/api/remote-command", methods=["POST"])
def api_remote_command():
    """Execute remote command via PsExec"""
    try:
        data = request.get_json()
        hostname = data.get("hostname", "").strip()
        ip = data.get("ip", "").strip()
        command = data.get("command", "").strip()
        
        if not hostname or not ip or not command:
            return jsonify({
                "ok": False,
                "error": "Hostname, IP ir komanda privalomi"
            }), 400
        
        psexec_path = r"C:\psexec\psexec.exe"
        if not Path(psexec_path).exists():
            return jsonify({
                "ok": False,
                "error": "PsExec nerastas"
            }), 404
        
        print(f"🔧 Executing command on {hostname} ({ip}): {command}")
        
        # Build PsExec command
        cmd = [
            psexec_path,
            "-accepteula",
            f"\\\\{ip}",
            "cmd",
            "/c",
            command
        ]
        
        try:
            # Execute with timeout
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=30,
                creationflags=subprocess.CREATE_NO_WINDOW if hasattr(subprocess, 'CREATE_NO_WINDOW') else 0
            )
            
            output = proc.stdout
            error = proc.stderr
            
            print(f"    Exit code: {proc.returncode}")
            print(f"    Output: {output[:200] if output else 'None'}...")
            
            if proc.returncode == 0 or output:
                return jsonify({
                    "ok": True,
                    "output": output or "Komanda įvykdyta sėkmingai",
                    "exit_code": proc.returncode
                })
            else:
                return jsonify({
                    "ok": False,
                    "error": error or f"Komanda grąžino klaidos kodą: {proc.returncode}"
                }), 500
                
        except subprocess.TimeoutExpired:
            print(f"    ⏱️ Timeout executing command")
            return jsonify({
                "ok": False,
                "error": "Komandos vykdymas užtruko per ilgai (>30s)"
            }), 500
            
        except Exception as e:
            print(f"    ❌ Error: {e}")
            return jsonify({
                "ok": False,
                "error": str(e)
            }), 500
            
    except Exception as e:
        print(f"💥 Remote command error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/analyze-computer", methods=["POST"])
def api_analyze_computer():
    """Analyze computer with OpenAI"""
    try:
        data = request.get_json()
        
        # Build prompt from computer data
        hostname = data.get('hostname', '')
        cpu = data.get('cpu', '')
        os_name = data.get('os', '')
        memory = data.get('memory', 'N/A')
        disk_c = data.get('disk_c', {})
        display_primary = data.get('display_primary', '')
        display_secondary = data.get('display_secondary', '')
        softemia = data.get('softemia', {})
        gosign = data.get('gosign', {})
        eset = data.get('eset', 'Neįdiegta')
        raso_web = data.get('raso_web', None)
        raso_tm = data.get('raso_tm', None)
        
        # Determine if it's KASA computer
        is_kasa = 'KASA' in hostname.upper()
        
        # Build info text
        info_lines = [
            f"Kompiuterio pavadinimas: {hostname}",
            f"CPU: {cpu}",
            f"OS: {os_name}",
        ]
        
        # Softemia - PATAISYTA: visada rodyti running statusą
        softemia_installed = softemia.get('installed', False)
        softemia_running = softemia.get('running', False)
        softemia_version = softemia.get('version')
        
        if softemia_version:
            info_lines.append(f"SOFTEMIA versija: {softemia_version}")
            info_lines.append(f"SOFTEMIA statusas: {'Veikia' if softemia_running else 'NEVEIKIA'}")
        elif softemia_installed:
            info_lines.append(f"SOFTEMIA: Įdiegta bet versija nežinoma")
            info_lines.append(f"SOFTEMIA statusas: {'Veikia' if softemia_running else 'NEVEIKIA'}")
        else:
            info_lines.append(f"SOFTEMIA: Neįdiegta")
        
        # GoSign - PATAISYTA: visada rodyti running statusą
        gosign_installed = gosign.get('installed', False)
        gosign_running = gosign.get('running', False)
        gosign_version = gosign.get('version')
        
        if gosign_version:
            info_lines.append(f"GOSIGN versija: {gosign_version}")
            info_lines.append(f"GOSIGN statusas: {'Veikia' if gosign_running else 'NEVEIKIA'}")
        elif gosign_installed:
            info_lines.append(f"GOSIGN: Įdiegtas bet versija nežinoma")
            info_lines.append(f"GOSIGN statusas: {'Veikia' if gosign_running else 'NEVEIKIA'}")
        else:
            info_lines.append(f"GOSIGN: Neįdiegtas")
        
        # RASO - LABAI SVARBU: perduodame TRUE/FALSE
        info_lines.append(f"RASO WEB: {raso_web}")
        info_lines.append(f"RASO TM: {raso_tm}")
        
        # Add disk info
        if disk_c:
            info_lines.append(f"C: {disk_c.get('free_gb', 0):.1f} GiB laisva iš {disk_c.get('total_gb', 0):.1f} GiB ({disk_c.get('percent_used', 0):.1f}% užimta)")
        
        # Add ESET - PATAISYTA: tikrinti ar ne "Neįdiegta"
        eset_installed = eset and eset != 'Neįdiegta' and eset.lower() != 'neįdiegta'
        info_lines.append(f"ESET: {'Įdiegtas' if eset_installed else 'Neįdiegtas'}")
        if eset_installed:
            info_lines.append(f"ESET versija: {eset}")
        
        # Add displays - PATAISYTA: tikrinti ar ne "None" arba "N/A"
        has_primary = display_primary and display_primary not in ['None', 'N/A', 'null']
        has_secondary = display_secondary and display_secondary not in ['None', 'N/A', 'null', None]
        
        info_lines.append(f"Pirmas ekranas: {'Veikia' if has_primary else 'Neveikia'}")
        if has_primary:
            info_lines.append(f"Pirmo ekrano modelis: {display_primary}")
            
        info_lines.append(f"Antras ekranas: {'Veikia' if has_secondary else 'Neveikia'}")
        if has_secondary:
            info_lines.append(f"Antro ekrano modelis: {display_secondary}")
        
        prompt = """Tu esi IT technikas, atsakingas tik už kompiuterio ir kasos sistemos sveikatą. Kai pateikiu kompiuterio informaciją, tu:

1. **Patikrink:**
   * Ar įdiegtas ESET. Jei ne, parašyk: „ESET neįdiegtas – galimi saugumo ir spausdinimo trikdžiai."
   * Ar įdiegtas GoSign. Jei ne, parašyk: „GoSign neįdiegtas – el. parašas neveiks."
   * Ar veikia Softemia. Jei neveikia, parašyk: „Softemia neveikia – el. parašas neveiks."
   * Ar veikia Raso WEB ir Raso TM. SVARBU: Tikrink tik kai matai "RASO WEB: False" arba "RASO TM: False". Jei matai "RASO WEB: True" ir "RASO TM: True" - NERAŠYK NIEKO apie RASO.
   * Softemia versiją. Jei < 1.5.5.5, parašyk: „Softemia pasenusi (versija X.X.X.X) – rekomenduojamas atnaujinimas į bent 1.5.5.5."
   * CPU – jei labai senas (Pentium, Celeron, Core 2 Duo, i3/i5 iki 3-čios kartos), parašyk: „Gali pasireikšti stiprūs sulėtėjimai – rekomenduojamas kompiuterio atnaujinimas."
   * C:\\ disko vietą – TIKTAI jei laisva vieta < 20 GB arba užimta > 85%, parašyk: „Mažai vietos diske – galimas kompiuterio sulėtėjimas, gali trikdyti kasos darbą."
   * Ekranus – TIKTAI jei hostname turi žodį "KASA" IR antras ekranas yra "None" arba "null", parašyk: „Neveikia vienas ekranas – galimai nėra rodomos reklamos klientams."

2. Jei VISKAS veikia tinkamai ir NĖRA JOKIŲ problemų, parašyk TIKTAI: „OK"

3. Jei RANDI bet kokių problemų, išvardyk TIKTAI problemas atskirose eilutėse. NERAŠYK "OK".

4. NIEKADA nerašyk „Išvada:", „Apibendrinimas:" ar panašių žodžių.

5. NIEKADA nekartok informacijos – jei parašei apie problemą, nerašyk jos dar kartą.

6. Ignoruok visus kitus neesminius duomenis (gamintojus, adresus, telefonus ir t.t.), išskyrus tuos, kurie turi įtakos programinei įrangai, diskui, CPU arba ekranams.

7. KRITIŠKAI SVARBU: 
   - Jei matai "RASO WEB: True" ir "RASO TM: True" - NERAŠYK nieko apie RASO
   - Jei laisva vieta > 20 GB IR užimta < 85% - NERAŠYK apie diską
   - Jei antras ekranas nėra "None" - NERAŠYK apie ekraną
   - Prieš rašydamas apie problemą, PERSKAITYK duomenis dar kartą!

Kompiuterio informacija:
""" + "\n".join(info_lines)
        
        # CONSOLE LOG PROMPT
        print("=" * 80)
        print("🤖 AI PROMPT:")
        print("=" * 80)
        print(prompt)
        print("=" * 80)
        
        try:
            # Call OpenAI (pigiausia modelis yra gpt-4o-mini)
            client = OpenAI(api_key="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")
            
            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "user", "content": prompt}
                ],
                max_tokens=500,
                temperature=0.3
            )
            
            ai_analysis = response.choices[0].message.content.strip()
            
            # CONSOLE LOG RESPONSE
            print("🤖 AI RESPONSE:")
            print("=" * 80)
            print(ai_analysis)
            print("=" * 80)
            
        except Exception as e:
            error_msg = str(e).lower()
            if "rate limit" in error_msg:
                ai_analysis = "API limitas viršytas. Bandykite vėliau."
            elif "invalid" in error_msg:
                ai_analysis = f"Neteisingas užklausos formatas: {str(e)}"
            else:
                ai_analysis = f"AI analizės klaida: {str(e)}"
        
        return jsonify({
            "ok": True,
            "analysis": ai_analysis
        })
        
    except Exception as e:
        print(f"💥 AI analysis error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500
        
        # PRIDĖKITE ŠĮ KODĄ Į app.py FAILĄ (prieš if __name__ == "__main__":)

import os
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

# Asset update progress tracking
asset_update_progress = {
    'status': 'idle',  # idle, running, completed, error
    'message': '',
    'progress': 0,
    'start_time': None,
    'error': None
}

@app.route("/api/asset-update/status")
def api_asset_update_status():
    """Get current asset update status"""
    try:
        # Get file modification times
        vaistines_file = Path('vaistines.xlsx')
        biuras_file = Path('biuras.xlsx')
        
        vaistines_updated = None
        biuras_updated = None
        
        if vaistines_file.exists():
            vaistines_updated = datetime.fromtimestamp(vaistines_file.stat().st_mtime).isoformat()
        
        if biuras_file.exists():
            biuras_updated = datetime.fromtimestamp(biuras_file.stat().st_mtime).isoformat()
        
        return jsonify({
            "ok": True,
            "progress": asset_update_progress,
            "last_updated": {
                "vaistines": vaistines_updated,
                "biuras": biuras_updated
            }
        })
    except Exception as e:
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/asset-update/start", methods=["POST"])
def api_asset_update_start():
    """Start asset update process"""
    global asset_update_progress
    
    try:
        data = request.get_json()
        update_type = data.get('type', 'both')  # vaistines, biuras, both
        
        if asset_update_progress['status'] == 'running':
            return jsonify({
                "ok": False,
                "error": "Asset update already in progress"
            }), 400
        
        # Reset progress
        asset_update_progress = {
            'status': 'running',
            'message': 'Paleidžiamas atnaujinimas...',
            'progress': 0,
            'start_time': time.time(),
            'error': None
        }
        
        # Start background thread
        thread = threading.Thread(target=asset_update_worker, args=(update_type,), daemon=True)
        thread.start()
        
        return jsonify({
            "ok": True,
            "message": "Asset update started"
        })
        
    except Exception as e:
        print(f"Asset update start error: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

@app.route("/api/asset-update/restart-app", methods=["POST"])
def api_asset_update_restart():
    """Restart the Python application"""
    try:
        print("🔄 Restarting application...")
        
        # Give a moment for the response to be sent
        def restart_app():
            time.sleep(1)
            os.execv(sys.executable, ['python'] + sys.argv)
        
        thread = threading.Thread(target=restart_app, daemon=True)
        thread.start()
        
        return jsonify({
            "ok": True,
            "message": "Application restarting..."
        })
        
    except Exception as e:
        print(f"Restart error: {e}")
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

def asset_update_worker(update_type):
    """Background worker for asset updates following exact C# process"""
    global asset_update_progress
    
    try:
        from selenium import webdriver
        from selenium.webdriver.common.by import By
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
        from selenium.webdriver.chrome.options import Options
        from selenium.common.exceptions import TimeoutException, WebDriverException
        import time
        import os
        
        # Chrome options
        chrome_options = Options()
        chrome_options.add_argument('--headless')  # KEEP DISABLED FOR NOW
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--disable-gpu')
        chrome_options.add_argument('--window-size=1920,1080')
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        # Set download preferences
        current_dir = os.getcwd()
        prefs = {
            "download.default_directory": current_dir,
            "download.prompt_for_download": False,
            "download.directory_upgrade": True,
            "safebrowsing.enabled": True
        }
        chrome_options.add_experimental_option("prefs", prefs)
        
        asset_update_progress.update({
            'message': 'Paleidžiamas Chrome...',
            'progress': 5
        })
        
        driver = webdriver.Chrome(options=chrome_options)
        driver.execute_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
        wait = WebDriverWait(driver, 30)
        
        try:
            if update_type in ['vaistines', 'both']:
                print("Starting vaistines report process...")
                
                asset_update_progress.update({
                    'message': 'Jungiamasi prie vaistinių reporto...',
                    'progress': 10
                })
                
                # Navigate to vaistines report page
                driver.get("https://lan.camelia.lt/Report/editreport.aspx?det=web50rep024063544c2442d0a5c1cbbbb6ab36c8")
                
                asset_update_progress.update({
                    'message': 'Prisijungiama...',
                    'progress': 15
                })
                
                # Login
                try:
                    username_field = wait.until(EC.presence_of_element_located((By.ID, "NameTextBox")))
                    password_field = driver.find_element(By.ID, "PasswordTextBox")
                    
                    username_field.clear()
                    username_field.send_keys("dovydas.bumbulis")
                    password_field.clear()
                    password_field.send_keys("Naujakuriu22")
                    
                    submit_button = driver.find_element(By.CSS_SELECTOR, "input[type=submit]")
                    submit_button.click()
                    
                    print("Login submitted for vaistines")
                    time.sleep(5)  # Wait for login redirect
                    
                    # NAVIGATE BACK TO REPORT PAGE AFTER LOGIN
                    print("Navigating back to vaistines report page after login...")
                    driver.get("https://lan.camelia.lt/Report/editreport.aspx?det=web50rep024063544c2442d0a5c1cbbbb6ab36c8")
                    time.sleep(3)
                    
                except Exception as e:
                    print(f"Login handling: {e}")
                
                asset_update_progress.update({
                    'message': 'Generuojamas vaistinių reportas...',
                    'progress': 25
                })
                
                # Wait for page and click Save & Run using JavaScript like C#
                time.sleep(5)
                
                # Execute JavaScript exactly like C# does
                save_run_script = """
                var runReportButton = document.getElementById('arunreport');
                if (runReportButton) {
                    runReportButton.click();
                    console.log('Save & Run clicked for vaistines');
                    return 'clicked';
                } else {
                    console.log('arunreport button not found for vaistines');
                    return 'not found';
                }
                """
                
                try:
                    result = driver.execute_script(save_run_script)
                    print(f"Save & Run script result for vaistines: {result}")
                    time.sleep(8)  # Wait for report generation
                except Exception as e:
                    print(f"Save & Run script error for vaistines: {e}")
                
                asset_update_progress.update({
                    'message': 'Eksportuojami vaistinių duomenys...',
                    'progress': 35
                })
                
                # Click Export to Excel using JavaScript like C#
                export_script = """
                var exportButton = document.getElementById('exportxls');
                if (exportButton) {
                    exportButton.click();
                    console.log('Export to Excel clicked for vaistines');
                    return 'clicked';
                } else {
                    console.log('exportxls button not found for vaistines');
                    return 'not found';
                }
                """
                
                try:
                    result = driver.execute_script(export_script)
                    print(f"Export script result for vaistines: {result}")
                    time.sleep(15)  # Wait for download
                except Exception as e:
                    print(f"Export script error for vaistines: {e}")
                
                # Rename downloaded file
                try:
                    downloaded_files = list(Path('.').glob('*.xlsx'))
                    current_time = time.time()
                    recent_files = []
                    
                    for f in downloaded_files:
                        if (current_time - f.stat().st_mtime) < 60:
                            if f.name not in ['vaistines.xlsx', 'biuras.xlsx']:
                                recent_files.append(f)
                    
                    if recent_files:
                        latest_file = max(recent_files, key=lambda x: x.stat().st_mtime)
                        if Path('vaistines.xlsx').exists():
                            Path('vaistines.xlsx').unlink()
                        latest_file.rename('vaistines.xlsx')
                        print(f"Renamed {latest_file.name} to vaistines.xlsx")
                    else:
                        print("No recent vaistines file found")
                        
                except Exception as e:
                    print(f"Error renaming vaistines file: {e}")
                
                asset_update_progress.update({
                    'message': 'Vaistinių assetai atnaujinti',
                    'progress': 50
                })
            
            if update_type in ['biuras', 'both']:
                print("Starting biuras report process...")
                
                asset_update_progress.update({
                    'message': 'Jungiamasi prie biuro reporto...',
                    'progress': 60
                })
                
                # Navigate to biuras report page
                driver.get("https://lan.camelia.lt/Report/editreport.aspx?det=web50rep1768ff1b11bf49c3a91693a38a9f0cf8")
                
                asset_update_progress.update({
                    'message': 'Kraunamas biuro reportas...',
                    'progress': 65
                })
                
                # May need to login again or already logged in
                try:
                    # Check if login form is present
                    username_field = driver.find_element(By.ID, "NameTextBox")
                    if username_field.is_displayed():
                        password_field = driver.find_element(By.ID, "PasswordTextBox")
                        
                        username_field.clear()
                        username_field.send_keys("dovydas.bumbulis")
                        password_field.clear()
                        password_field.send_keys("Naujakuriu22")
                        
                        submit_button = driver.find_element(By.CSS_SELECTOR, "input[type=submit]")
                        submit_button.click()
                        
                        print("Login submitted for biuras")
                        time.sleep(5)
                        
                        # NAVIGATE BACK TO BIURAS REPORT PAGE AFTER LOGIN
                        print("Navigating back to biuras report page after login...")
                        driver.get("https://lan.camelia.lt/Report/editreport.aspx?det=web50rep1768ff1b11bf49c3a91693a38a9f0cf8")
                        time.sleep(3)
                    else:
                        print("Already logged in for biuras")
                except:
                    print("Already logged in for biuras")
                
                asset_update_progress.update({
                    'message': 'Generuojamas biuro reportas...',
                    'progress': 75
                })
                
                # Wait and click Save & Run
                time.sleep(5)
                
                save_run_script = """
                var runReportButton = document.getElementById('arunreport');
                if (runReportButton) {
                    runReportButton.click();
                    console.log('Save & Run clicked for biuras');
                    return 'clicked';
                } else {
                    console.log('arunreport button not found for biuras');
                    return 'not found';
                }
                """
                
                try:
                    result = driver.execute_script(save_run_script)
                    print(f"Save & Run script result for biuras: {result}")
                    time.sleep(8)
                except Exception as e:
                    print(f"Save & Run script error for biuras: {e}")
                
                asset_update_progress.update({
                    'message': 'Eksportuojami biuro duomenys...',
                    'progress': 85
                })
                
                # Click Export to Excel
                export_script = """
                var exportButton = document.getElementById('exportxls');
                if (exportButton) {
                    exportButton.click();
                    console.log('Export to Excel clicked for biuras');
                    return 'clicked';
                } else {
                    console.log('exportxls button not found for biuras');
                    return 'not found';
                }
                """
                
                try:
                    result = driver.execute_script(export_script)
                    print(f"Export script result for biuras: {result}")
                    time.sleep(15)
                except Exception as e:
                    print(f"Export script error for biuras: {e}")
                
                # Rename downloaded file
                try:
                    downloaded_files = list(Path('.').glob('*.xlsx'))
                    current_time = time.time()
                    recent_files = []
                    
                    for f in downloaded_files:
                        if (current_time - f.stat().st_mtime) < 60:
                            if f.name not in ['vaistines.xlsx', 'biuras.xlsx']:
                                recent_files.append(f)
                    
                    if recent_files:
                        latest_file = max(recent_files, key=lambda x: x.stat().st_mtime)
                        if Path('biuras.xlsx').exists():
                            Path('biuras.xlsx').unlink()
                        latest_file.rename('biuras.xlsx')
                        print(f"Renamed {latest_file.name} to biuras.xlsx")
                    else:
                        print("No recent biuras file found")
                        
                except Exception as e:
                    print(f"Error renaming biuras file: {e}")
                
                asset_update_progress.update({
                    'message': 'Biuro assetai atnaujinti',
                    'progress': 95
                })
            
            asset_update_progress.update({
                'status': 'completed',
                'message': 'Visi assetai sėkmingai atnaujinti!',
                'progress': 100
            })
            print("All asset updates completed successfully!")
            
        finally:
            driver.quit()
            
    except Exception as e:
        print(f"Asset update error: {e}")
        import traceback
        traceback.print_exc()
        
        asset_update_progress.update({
            'status': 'error',
            'message': f'Klaida: {str(e)}',
            'error': str(e)
        })
        
@app.route("/api/start-ads", methods=["POST"])
def api_start_ads():
    """Start ads (Monitoriai.exe) on remote computer"""
    try:
        data = request.get_json()
        hostname = data.get("hostname", "").strip()
        ip = data.get("ip", "").strip()
        
        if not hostname or not ip:
            return jsonify({
                "ok": False,
                "error": "Hostname ir IP privalomi"
            }), 400
        
        print(f"🟢 Starting ads on {hostname} ({ip})")
        
        # Paths
        remote_admin_path = f"\\\\{hostname}\\c$\\_admin"
        toolbox_vbs = f"{remote_admin_path}\\toolbox.vbs"
        toolbox_bat = f"{remote_admin_path}\\toolbox.bat"
        
        # VBS content (updated to only handle monitoriai.exe)
        vbs_content = '''If WScript.Arguments.length = 0 Then
   Set objShell = CreateObject("Shell.Application")
   objShell.ShellExecute "wscript.exe", Chr(34) & _
      WScript.ScriptFullName & Chr(34) & " uac", "", "runas", 1
Else
  sEXE = "C:/_admin/toolbox.bat"
with CreateObject("WScript.Shell")
  .Run sEXE & " " & sParams, 1, true
end with
End If'''
        
        # BAT content (only monitoriai.exe, no opkasa)
        bat_content = '''@echo off
taskkill /F /IM "monitoriai.exe" /T
cd C:\\tsm
start C:\\tsm\\Monitoriai.exe'''
        
        # Create _admin folder if doesn't exist
        from pathlib import Path
        Path(remote_admin_path).mkdir(parents=True, exist_ok=True)
        
        # Write VBS file
        with open(toolbox_vbs, 'w', encoding='utf-8') as f:
            f.write(vbs_content)
        
        # Write BAT file
        with open(toolbox_bat, 'w', encoding='utf-8') as f:
            f.write(bat_content)
        
        print(f"✅ Created toolbox.vbs and toolbox.bat on {hostname}")
        
        # Execute VBS using PsExec
        psexec_path = r"C:\psexec\psexec.exe"
        if not Path(psexec_path).exists():
            return jsonify({
                "ok": False,
                "error": "PsExec nerastas"
            }), 404
        
        cmd = [
            psexec_path,
            "-accepteula",
            "-u", ".\\tsm",
            "-p", "projektas",
            "-i",
            "-d",
            f"\\\\{hostname}",
            "cmd",
            "/c",
            f"C:\\_admin\\toolbox.vbs"
        ]
        
        subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW if hasattr(subprocess, 'CREATE_NO_WINDOW') else 0
        )
        
        print(f"🚀 Executed toolbox.vbs on {hostname}")
        
        return jsonify({
            "ok": True,
            "message": f"Reklamos paleidžiamos {hostname}"
        })
        
    except Exception as e:
        print(f"💥 Start ads error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500

if __name__ == "__main__":
    print("=" * 60)
    print("🚀 Starting IT Dashboard on http://127.0.0.1:5000")
    print(f"📦 Pharmacy cache: {len(pharmacy_cache)} entries loaded")
    print("🔄 Auto-refresh: Every 30 minutes")
    print("=" * 60)
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)