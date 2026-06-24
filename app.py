import os
import json
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

CACHE_FILE = 'feed_cache.json'
CACHE_EXPIRY_SECONDS = 3600  # Cache for 1 hour

def fetch_and_parse_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        xml_data = response.read()
    
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title = entry.find('atom:title', ns)
        entry_id = entry.find('atom:id', ns)
        updated = entry.find('atom:updated', ns)
        link = entry.find('atom:link[@rel="alternate"]', ns)
        if link is None:
            link = entry.find('atom:link', ns)
        content = entry.find('atom:content', ns)
        
        link_href = link.attrib.get('href', '') if link is not None else ''
        
        entries.append({
            'title': title.text if title is not None else '',
            'id': entry_id.text if entry_id is not None else '',
            'updated': updated.text if updated is not None else '',
            'link': link_href,
            'content': content.text if content is not None else ''
        })
    
    # Sort entries by updated date descending (latest first)
    entries.sort(key=lambda x: x.get('updated', ''), reverse=True)
    return entries

def get_cached_notes(force_refresh=False):
    now = time.time()
    
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            mtime = os.path.getmtime(CACHE_FILE)
            if now - mtime < CACHE_EXPIRY_SECONDS:
                with open(CACHE_FILE, 'r') as f:
                    return json.load(f), "cache"
        except Exception:
            pass
            
    try:
        entries = fetch_and_parse_feed()
        with open(CACHE_FILE, 'w') as f:
            json.dump(entries, f)
        return entries, "fresh"
    except Exception as e:
        # Fallback to expired cache if fetch fails
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r') as f:
                    return json.load(f), "offline_cache"
            except Exception:
                pass
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        notes, source = get_cached_notes(force_refresh)
        return jsonify({
            'status': 'success',
            'source': source,
            'data': notes
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    # Defaulting to 5001 to avoid macOS AirPlay port conflict on 5000
    app.run(debug=True, host='127.0.0.1', port=5001)
