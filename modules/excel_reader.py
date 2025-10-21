"""
Excel failo skaitymas ir duomenų apdorojimas
"""
import pandas as pd
from pathlib import Path
from typing import List, Dict, Optional
import re

class ExcelReader:
    def __init__(self, excel_path: str = "vaistines.xlsx"):
        self.excel_path = Path(excel_path)
        self.df = None
        
    def load_data(self) -> bool:
        """Užkrauna Excel failą"""
        try:
            # Try with automatic delimiter detection
            self.df = pd.read_csv(self.excel_path, sep=None, engine='python', encoding='utf-8')
            return True
        except Exception as e:
            print(f"Klaida skaitant CSV su auto delimiter: {e}")
            try:
                # Try with tab separator
                self.df = pd.read_csv(self.excel_path, sep='\t', encoding='utf-8', on_bad_lines='skip')
                return True
            except Exception as e2:
                print(f"Klaida skaitant CSV su tab: {e2}")
                try:
                    # Try reading as Excel
                    self.df = pd.read_excel(self.excel_path)
                    return True
                except Exception as e3:
                    print(f"Klaida skaitant XLSX: {e3}")
                    return False
    
    def search_pharmacy(self, pharmacy_code: str) -> List[Dict]:
        """
        Ieško kompiuterių pagal TIKSLŲ vaistinės kodą
        F2 -> tik F2-xxx, NE F20, F216 ir t.t.
        """
        if self.df is None:
            self.load_data()
        
        # Išvalome įvestį - PAKEISTA ČIA STORING ORIGINAL INPUT
        original_input = pharmacy_code.strip().upper()
        pharmacy_code = original_input
        if not pharmacy_code.startswith('F'):
            pharmacy_code = 'F' + pharmacy_code
        
        # Ištraukiame skaičių po F
        code_number = re.sub(r'[^0-9]', '', pharmacy_code[1:])
        
        if not code_number:
            return []
        
        # TIKSLUS pattern: F{number}- arba F{number}_
        search_pattern = f"^F{code_number}[-_]"
        
        if self.df is None or self.df.empty:
            return []
        
        column_name = self.df.columns[0]
        
        # Naudojame regex su ^ (pradžia) ir [-_] (separator)
        filtered = self.df[self.df[column_name].astype(str).str.match(search_pattern, na=False)]
        
        computers = []
        for _, row in filtered.iterrows():
            computer = self._parse_computer_row(row)
            if computer:
                computers.append(computer)
        
        return computers
    
    def _parse_computer_row(self, row) -> Optional[Dict]:
        """
        Išgauna kompiuterio informaciją iš eilutės
        Columns order: Computer Name, IP Address, Operating System, Manufacturer, Model, Processor, Hard Disk, Printers, Display, Software
        """
        try:
            hostname = str(row.iloc[0]) if pd.notna(row.iloc[0]) else ""
            ip = str(row.iloc[1]) if pd.notna(row.iloc[1]) else ""
            os_name = str(row.iloc[2]) if pd.notna(row.iloc[2]) else ""
            manufacturer = str(row.iloc[3]) if pd.notna(row.iloc[3]) else ""
            model = str(row.iloc[4]) if pd.notna(row.iloc[4]) else ""
            processor = str(row.iloc[5]) if pd.notna(row.iloc[5]) else ""
            hard_disk = str(row.iloc[6]) if len(row) > 6 and pd.notna(row.iloc[6]) else ""
            printers = str(row.iloc[7]) if len(row) > 7 and pd.notna(row.iloc[7]) else ""
            display = str(row.iloc[8]) if len(row) > 8 and pd.notna(row.iloc[8]) else ""
            software = str(row.iloc[9]) if len(row) > 9 and pd.notna(row.iloc[9]) else ""
            
            # Parse disk info
            disk_info = self._parse_disk_info(hard_disk)
            
            # RAM info is not available in Excel, use N/A
            memory = "N/A"
            
            # Parse software for Softemia and GoSign
            software_filtered = self._filter_software(software)
            
            # Parse printers - remove monitors
            printers_filtered = self._filter_printers(printers)
            
            # Parse display - get primary monitor only
            primary_display = self._get_primary_display(display)
            
            return {
                "hostname": hostname,
                "ip": ip,
                "os": os_name,
                "manufacturer": manufacturer,
                "model": model,
                "processor": processor,
                "memory": memory,
                "disk_info": disk_info,
                "printers": printers_filtered,
                "display": primary_display,
                "software": software_filtered,
                "software_full": software,
            }
        except Exception as e:
            print(f"Klaida apdorojant eilutę: {e}")
            return None
    
    def _parse_disk_info(self, disk_str: str) -> List[Dict]:
        """
        Išgauna disko informaciją
        Format: "C:: 126.0 GiB free of 238.2 GiB"
        """
        disks = []
        if not disk_str or disk_str == "nan":
            return disks
        
        # Regex pattern: "LETTER:: X.X GiB free of Y.Y GiB"
        pattern = r'([A-Z]:):\s*([\d.]+)\s*GiB\s*free\s*of\s*([\d.]+)\s*GiB'
        matches = re.findall(pattern, disk_str)
        
        for match in matches:
            letter, free, total = match
            try:
                free_gb = float(free)
                total_gb = float(total)
                used_gb = total_gb - free_gb
                percent_used = (used_gb / total_gb * 100) if total_gb > 0 else 0
                
                disks.append({
                    "letter": letter,
                    "free_gb": free_gb,
                    "total_gb": total_gb,
                    "used_gb": used_gb,
                    "percent_used": percent_used,
                })
            except ValueError:
                continue
        
        return disks
    
    def _filter_software(self, software_str: str) -> Dict[str, str]:
        """
        Išfiltruoja tik Softemia ir GoSign programas su versijomis
        """
        result = {
            "softemia": None,
            "gosign": None,
        }
        
        if not software_str or software_str == "nan":
            return result
        
        # Split by comma
        software_list = software_str.split(', ')
        
        for item in software_list:
            item_lower = item.lower()
            if 'softemia' in item_lower:
                result['softemia'] = item.strip()
            elif 'gosign' in item_lower:
                result['gosign'] = item.strip()
        
        return result
    
    def _filter_printers(self, printers_str: str) -> str:
        """
        Išfiltruoja spausdintuvus - pašalina monitorius
        """
        if not printers_str or printers_str == "nan":
            return ""
        
        # Monitor brands/keywords to filter out
        monitor_keywords = [
            'fujitsu', 'phl', 'philips', 'samsung', 'lg',
            'dell', 'asus', 'benq', 'aoc', 'viewsonic', 'acer', 'hp',
            'lenovo', 'display', 'monitor', 'lcd', 'led', 'syncmaster'
        ]
        
        # Split printers by comma
        printers_list = printers_str.split(', ')
        filtered_printers = []
        
        for printer in printers_list:
            printer_lower = printer.lower()
            # Check if it's a monitor
            is_monitor = any(keyword in printer_lower for keyword in monitor_keywords)
            
            if not is_monitor and printer.strip():
                filtered_printers.append(printer.strip())
        
        return ', '.join(filtered_printers) if filtered_printers else ""
    
    def _get_primary_display(self, display_str: str) -> Dict[str, str]:
        """
        Grąžina primary ir secondary monitorius
        """
        if not display_str or display_str == "nan":
            return {"primary": "N/A", "secondary": None}
        
        # Split by comma
        displays = [d.strip() for d in display_str.split(',') if d.strip()]
        
        if len(displays) == 0:
            return {"primary": "N/A", "secondary": None}
        elif len(displays) == 1:
            return {"primary": displays[0], "secondary": None}
        else:
            return {"primary": displays[0], "secondary": displays[1]}