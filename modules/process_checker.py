"""
Process and Service checker per PsExec
"""
import subprocess
import asyncio
from pathlib import Path
from typing import Dict, Optional

class ProcessChecker:
    def __init__(self, psexec_path: str = r"C:\psexec\PsExec.exe"):
        self.psexec_path = Path(psexec_path)
        
    async def check_processes(self, hostname: str, ip: str) -> Dict[str, bool]:
        """
        Tikrina ar kritiniai procesai/servisai veikia
        """
        results = {
            "raso_web": None,      # RASOHTTPServer.exe
            "raso_tm": None,       # Raso_TM_Bridge.exe
            "softemia": None,      # mcard-toolbox.exe
            "gosign": None,        # GoSign service
        }
        
        if not self.psexec_path.exists():
            print(f"⚠️ PsExec not found at {self.psexec_path}")
            return results
        
        try:
            # Check processes
            results["raso_web"] = await self._check_process(ip, "RASOHTTPServer.exe")
            results["raso_tm"] = await self._check_process(ip, "Raso_TM_Bridge.exe")
            results["softemia"] = await self._check_process(ip, "mcard-toolbox.exe")
            
            # Check GoSign service
            results["gosign"] = await self._check_service(ip, "GoSign")
            
        except Exception as e:
            print(f"💥 Process check error for {hostname}: {e}")
        
        return results
    
    async def _check_process(self, ip: str, process_name: str) -> Optional[bool]:
        """Tikrina ar procesas veikia per tasklist"""
        try:
            cmd = [
                str(self.psexec_path),
                f"\\\\{ip}",
                "-nobanner",
                "tasklist",
                "/FI", f"IMAGENAME eq {process_name}"
            ]
            
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=10)
            output = stdout.decode('utf-8', errors='ignore')
            
            # Check if process name appears in output
            is_running = process_name.lower() in output.lower()
            
            return is_running
            
        except asyncio.TimeoutError:
            print(f"⏱️ Timeout checking {process_name} on {ip}")
            return None
        except Exception as e:
            print(f"❌ Error checking {process_name} on {ip}: {e}")
            return None
    
    async def _check_service(self, ip: str, service_name: str) -> Optional[bool]:
        """Tikrina ar servisas veikia per sc query"""
        try:
            cmd = [
                str(self.psexec_path),
                f"\\\\{ip}",
                "-nobanner",
                "sc",
                "query",
                service_name
            ]
            
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=10)
            output = stdout.decode('utf-8', errors='ignore')
            
            # Check if service is RUNNING
            is_running = "RUNNING" in output.upper()
            
            return is_running
            
        except asyncio.TimeoutError:
            print(f"⏱️ Timeout checking service {service_name} on {ip}")
            return None
        except Exception as e:
            print(f"❌ Error checking service {service_name} on {ip}: {e}")
            return None