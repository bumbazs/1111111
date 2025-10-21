"""
Ping monitoringas background thread'e
"""
import threading
import time
from typing import Callable, Dict, Optional
from dataclasses import dataclass, field
from .network_utils import ping_host

@dataclass
class HostStatus:
    """Hosto būsenos informacija"""
    hostname: str
    ip: str
    is_online: bool = False
    response_time: Optional[float] = None
    status: str = "pending"
    consecutive_timeouts: int = 0
    last_ping_time: float = 0
    ping_history: list = field(default_factory=list)
    
    def update_ping(self, response_time: Optional[float]):
        """Atnaujina ping rezultatą"""
        current_time = time.time()
        self.last_ping_time = current_time
        self.response_time = response_time
        
        self.ping_history.append((current_time, response_time))
        if len(self.ping_history) > 100:
            self.ping_history.pop(0)
        
        if response_time is not None:
            self.is_online = True
            
            if self.consecutive_timeouts > 0:
                self.status = "unstable"
            else:
                self.status = "online"
            
            self.consecutive_timeouts = 0
        else:
            self.is_online = False
            self.consecutive_timeouts += 1
            
            if self.consecutive_timeouts >= 1:
                if self.status == "online":
                    self.status = "unstable"
                else:
                    self.status = "offline"

class PingMonitor:
    """Monitorina kelis hostus thread'uose"""
    
    def __init__(self, interval: int = 3, timeout: int = 2):
        self.interval = interval
        self.timeout = timeout
        self.hosts: Dict[str, HostStatus] = {}
        self.running = False
        self.threads = []
        self.lock = threading.Lock()
    
    def add_host(self, hostname: str, ip: str):
        """Prideda hostą monitoringui"""
        with self.lock:
            if ip not in self.hosts:
                self.hosts[ip] = HostStatus(hostname=hostname, ip=ip)
    
    def remove_host(self, ip: str):
        """Pašalina hostą iš monitoringo"""
        with self.lock:
            if ip in self.hosts:
                del self.hosts[ip]
    
    def clear_hosts(self):
        """Pašalina visus hostus"""
        with self.lock:
            self.hosts.clear()
    
    def get_status(self, ip: str) -> Optional[HostStatus]:
        """Grąžina hosto būseną"""
        with self.lock:
            return self.hosts.get(ip)
    
    def get_all_statuses(self) -> Dict[str, dict]:
        """Grąžina visų hostų būsenas kaip dict"""
        with self.lock:
            result = {}
            for ip, status in self.hosts.items():
                result[ip] = {
                    "hostname": status.hostname,
                    "ip": status.ip,
                    "is_online": status.is_online,
                    "response_time": status.response_time,
                    "status": status.status,
                    "ping_history": status.ping_history[-20:],  # Paskutiniai 20
                }
            return result
    
    def start(self):
        """Pradeda monitoringą"""
        self.running = True
        
        with self.lock:
            for ip in self.hosts.keys():
                thread = threading.Thread(target=self._monitor_host, args=(ip,), daemon=True)
                thread.start()
                self.threads.append(thread)
    
    def stop(self):
        """Sustabdo monitoringą"""
        self.running = False
        
        for thread in self.threads:
            thread.join(timeout=5)
        
        self.threads.clear()
    
    def _monitor_host(self, ip: str):
        """Monitorina vieną hostą"""
        while self.running:
            try:
                response_time = ping_host(ip, self.timeout)
                
                with self.lock:
                    if ip in self.hosts:
                        self.hosts[ip].update_ping(response_time)
                
                time.sleep(self.interval)
                
            except Exception as e:
                print(f"Monitor klaida {ip}: {e}")
                time.sleep(self.interval)