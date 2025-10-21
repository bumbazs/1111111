"""
Tinklo utility funkcijos
"""
import subprocess
import platform
import re
from typing import Optional

def ping_host(host: str, timeout: int = 2) -> Optional[float]:
    """Pingina hostą ir grąžina response laiką ms"""
    param = '-n' if platform.system().lower() == 'windows' else '-c'
    timeout_param = '-w' if platform.system().lower() == 'windows' else '-W'
    
    command = ['ping', param, '1', timeout_param, str(timeout * 1000 if platform.system().lower() == 'windows' else timeout), host]
    
    try:
        output = subprocess.check_output(command, stderr=subprocess.STDOUT, universal_newlines=True, timeout=timeout + 1)
        
        if platform.system().lower() == 'windows':
            match = re.search(r'time[=<](\d+)ms', output, re.IGNORECASE)
        else:
            match = re.search(r'time=([\d.]+)\s*ms', output, re.IGNORECASE)
        
        if match:
            return float(match.group(1))
        
        return 0.0
        
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        return None
    except Exception as e:
        print(f"Ping klaida: {e}")
        return None

def is_host_reachable(host: str, timeout: int = 2) -> bool:
    """Tiesiog patikrina ar hostas pasiekiamas"""
    return ping_host(host, timeout) is not None