"""
Biuro Darbuotojai Routes
"""
from flask import Blueprint, render_template, jsonify
import pandas as pd
from pathlib import Path
from datetime import datetime

biuro_darbuotojai_bp = Blueprint('biuro_darbuotojai', __name__, 
                          url_prefix='/plugins/biuro_darbuotojai',
                          static_folder='static',
                          template_folder='templates')

# Excel file path (same directory as main app)
EXCEL_FILE = Path('biuras.xlsx')

def load_office_employees():
    """Load employees from Excel file"""
    try:
        if not EXCEL_FILE.exists():
            print(f"⚠️ Excel file not found: {EXCEL_FILE}")
            return []
        
        # Read Excel file
        df = pd.read_excel(EXCEL_FILE)
        
        # Expected columns: User Name, Full Name, Asset ID, Computer Name, Domain, IP Address, Last Seen
        employees = []
        
        for _, row in df.iterrows():
            try:
                employee = {
                    'user_name': str(row.get('User Name', '')).strip(),
                    'full_name': str(row.get('Full Name', '')).strip(),
                    'asset_id': str(row.get('Asset ID', '')).strip(),
                    'computer_name': str(row.get('Computer Name', '')).strip(),
                    'domain': str(row.get('Domain', '')).strip(),
                    'ip_address': str(row.get('IP Address', '')).strip(),
                    'last_seen': str(row.get('Last Seen', '')).strip(),
                }
                
                # Only add if has required fields
                if employee['full_name'] and employee['ip_address']:
                    employees.append(employee)
                    
            except Exception as e:
                print(f"Error parsing row: {e}")
                continue
        
        print(f"✅ Loaded {len(employees)} office employees")
        return employees
        
    except Exception as e:
        print(f"💥 Error loading office employees: {e}")
        import traceback
        traceback.print_exc()
        return []

@biuro_darbuotojai_bp.route('/')
def index():
    """Main plugin page"""
    return render_template('biuro_darbuotojai/view.html')

@biuro_darbuotojai_bp.route('/api/employees')
def api_employees():
    """Get list of all office employees"""
    try:
        employees = load_office_employees()
        
        if not employees:
            return jsonify({
                "ok": False,
                "error": f"Nepavyko užkrauti darbuotojų iš failo '{EXCEL_FILE}'. Patikrinkite ar failas egzistuoja toje pačioje direktorijoje kaip app.py"
            }), 404
        
        # Sort by full name
        employees.sort(key=lambda x: x['full_name'])
        
        return jsonify({
            "ok": True,
            "employees": employees,
            "count": len(employees)
        })
        
    except Exception as e:
        print(f"💥 API error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            "ok": False,
            "error": str(e)
        }), 500