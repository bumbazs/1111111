"""
Screenshot užfiksavimas per VNC - tik primary display su cropping
"""
import subprocess
import asyncio
from pathlib import Path
import time
from typing import Optional

class ScreenshotCapture:
    def __init__(self, vncsnapshot_exe: str = "vncsnapshot.exe", 
                 password_file: str = "vncpasswd.file",
                 screenshot_dir: str = "static/screenshots",
                 timeout: int = 30):
        self.vncsnapshot = Path(vncsnapshot_exe)
        self.password_file = Path(password_file)
        self.screenshot_dir = Path(screenshot_dir)
        self.timeout = timeout
        
        self.screenshot_dir.mkdir(parents=True, exist_ok=True)
    
    async def capture(self, hostname: str, ip: str, port: int = 5900) -> Optional[str]:
        """
        Užfiksuoja screenshot ir automatiškai nukerta į primary display
        """
        timestamp = int(time.time())
        safe_hostname = "".join(c if c.isalnum() or c in "._-" else "_" for c in hostname)
        filename = f"{safe_hostname}_{timestamp}.png"
        output_path = self.screenshot_dir / filename
        
        target = f"{ip}::{port}"
        
        if self.password_file.exists():
            cmd = [
                str(self.vncsnapshot),
                "-passwd", str(self.password_file),
                "-quality", "75",
                "-compresslevel", "0",
                target,
                str(output_path)
            ]
        else:
            cmd = [
                str(self.vncsnapshot),
                "-quality", "75", 
                "-compresslevel", "0",
                target,
                str(output_path)
            ]
        
        try:
            process = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE
            )
            
            try:
                stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=self.timeout)
            except asyncio.TimeoutError:
                process.kill()
                await process.wait()
                print(f"Screenshot timeout {hostname}")
                return None
            
            if process.returncode == 0 and output_path.exists():
                # Post-process: crop to primary monitor
                cropped = await self._crop_to_primary(output_path, hostname)
                
                if cropped:
                    return filename
                else:
                    # Jei crop nepavyko, grąžiname originalą
                    return filename
            else:
                error_msg = stderr.decode('utf-8', errors='ignore') if stderr else "Unknown error"
                print(f"Screenshot klaida {hostname}: {error_msg}")
                return None
                
        except Exception as e:
            print(f"Screenshot exception {hostname}: {e}")
            return None
    
    async def _crop_to_primary(self, image_path: Path, hostname: str) -> bool:
        """
        Nukerta screenshot į primary monitor (kairę pusę)
        """
        try:
            from PIL import Image
            
            img = Image.open(image_path)
            width, height = img.size
            
            print(f"Screenshot {hostname}: {width}x{height}")
            
            # Jei plotis > 2000px, tai dual/triple monitor setup
            if width > 2000:
                # Apskaičiuojame primary monitor plotį
                # Dažniausios rezoliucijos: 1920, 1680, 1600, 1366, 1280
                if width >= 3840:  # Triple monitor arba 4K dual
                    primary_width = 1920
                elif width >= 3000:  # Dual 1920 + 1920
                    primary_width = 1920
                elif width >= 2560:  # 1920 + kažkas
                    primary_width = 1920
                else:  # 1366 + kažkas arba mažesnis
                    primary_width = min(1600, width // 2)
                
                print(f"Cropping to primary monitor: {primary_width}x{height}")
                
                # Crop į kairę pusę (primary monitor)
                img_cropped = img.crop((0, 0, primary_width, height))
                img_cropped.save(image_path, 'PNG', optimize=True)
                
                print(f"✓ Cropped {hostname}: {width}x{height} -> {primary_width}x{height}")
                return True
            else:
                print(f"✓ Single monitor detected {hostname}: {width}x{height}, no crop needed")
                return True
                
        except ImportError:
            print("⚠ PIL/Pillow not installed. Install with: pip install Pillow")
            print("  Screenshots will show all monitors until Pillow is installed.")
            return False
        except Exception as e:
            print(f"✗ Error cropping {hostname}: {e}")
            return False
    
    def cleanup_screenshot(self, filename: str):
        """Ištrina screenshot failą"""
        try:
            filepath = self.screenshot_dir / filename
            filepath.unlink(missing_ok=True)
        except Exception as e:
            print(f"Cleanup klaida: {e}")
    
    def cleanup_all(self):
        """Ištrina visus screenshot'us"""
        try:
            for file in self.screenshot_dir.glob("*.png"):
                file.unlink()
        except Exception as e:
            print(f"Cleanup all klaida: {e}")