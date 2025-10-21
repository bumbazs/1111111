"""
Assetų atnaujinimas Routes
"""
from flask import Blueprint, render_template, jsonify

asset_update_bp = Blueprint('asset_update', __name__, 
                          url_prefix='/plugins/asset_update',
                          static_folder='static',
                          template_folder='templates')

@asset_update_bp.route('/')
def index():
    return render_template('asset_update/view.html')

@asset_update_bp.route('/api/data')
def api_data():
    return jsonify({
        "ok": True,
        "message": "Hello from Assetų atnaujinimas!"
    })
