"""
Konfigūracija: spalvos, stiliai, konstantos
"""

# Spalvos
COLORS = {
    "bg_primary": "#fafaf9",
    "bg_secondary": "#ffffff",
    "bg_card": "#ffffff",
    "bg_card_hover": "#fffbeb",
    
    # Būsenos spalvos
    "status_online": "#10b981",
    "status_offline": "#ef4444",
    "status_unstable": "#f59e0b",
    "status_pending": "#6b7280",
    
    # Tekstas
    "text_primary": "#18181b",
    "text_secondary": "#71717a",
    "text_tertiary": "#a1a1aa",
    
    # Akcento spalvos
    "accent_blue": "#3b82f6",
    "accent_purple": "#8b5cf6",
    
    # Progress bar
    "progress_bg": "#f4f4f5",
    "progress_fill_ok": "#10b981",
    "progress_fill_warning": "#f59e0b",
    "progress_fill_danger": "#ef4444",
}

# Tinklo nustatymai
NETWORK = {
    "ping_interval": 3,
    "ping_timeout": 2,
    "screenshot_timeout": 30,
}

# VNC nustatymai
VNC = {
    "port": 5900,
    "password_file": "vncpasswd.file",
    "snapshot_exe": "vncsnapshot.exe",
}

# Failų nustatymai
FILES = {
    "excel_file": "vaistines.xlsx",
    "screenshot_dir": "static/screenshots",
}

# WordPress API nustatymai
WORDPRESS = {
    "api_url": "https://mano.camelia.lt/wp-json/wp/v2/vaistines-v",
    "base_url": "https://mano.camelia.lt/vaistines-v/",
}