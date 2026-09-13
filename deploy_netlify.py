#!/usr/bin/env python3
"""
StoryPulse Netlify Direct Deployer
Pushes the local public/ directory directly to Netlify via the Netlify REST API.
Zero external dependencies required (uses Python standard library).
"""

import os
import sys
import json
import zipfile
import tempfile
import urllib.request
import urllib.error

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(SCRIPT_DIR, "public")

def package_zip(target_zip_path):
    print(f"📦 Packaging '{PUBLIC_DIR}' into deployable zip archive...")
    with zipfile.ZipFile(target_zip_path, "w", zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(PUBLIC_DIR):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, PUBLIC_DIR)
                zipf.write(full_path, rel_path)
    size_kb = round(os.path.getsize(target_zip_path) / 1024, 1)
    print(f"✅ Packaged successfully ({size_kb} KB).")

def deploy_to_netlify(token, site_id=None):
    with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tmp:
        zip_path = tmp.name

    try:
        package_zip(zip_path)
        
        with open(zip_path, "rb") as f:
            zip_bytes = f.read()

        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/zip",
            "User-Agent": "StoryPulseDeployer/1.0"
        }

        if site_id:
            url = f"https://api.netlify.com/api/v1/sites/{site_id}/deploys"
            print(f"🚀 Pushing update to existing Netlify site (ID: {site_id})...")
        else:
            url = "https://api.netlify.com/api/v1/sites"
            print("🚀 Creating and deploying new site on Netlify...")

        req = urllib.request.Request(url, data=zip_bytes, headers=headers, method="POST")

        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))

        site_url = data.get("ssl_url") or data.get("url")
        deploy_url = data.get("deploy_ssl_url") or data.get("deploy_url")
        site_name = data.get("name")
        returned_site_id = data.get("site_id") or data.get("id")

        print("\n" + "="*55)
        print("🎉 Successfully pushed StoryPulse to Netlify!")
        print("="*55)
        print(f"🌐 Live Site URL:   {site_url}")
        print(f"🔗 Deploy URL:      {deploy_url}")
        print(f"🆔 Site ID:         {returned_site_id}")
        print(f"🏷️ Site Name:       {site_name}")
        print("="*55)
        print("\nTip: To update this site in the future, pass the Site ID:")
        print(f"python3 deploy_netlify.py {returned_site_id}\n")

    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8", errors="replace")
        print(f"❌ Netlify API Error (HTTP {e.code}): {e.reason}", file=sys.stderr)
        print(f"Response: {error_body}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"❌ Deployment failed: {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        if os.path.exists(zip_path):
            os.remove(zip_path)

if __name__ == "__main__":
    token = os.environ.get("NETLIFY_AUTH_TOKEN")
    if not token:
        print("Netlify Personal Access Token is required.")
        print("You can generate one for free in 30 seconds:")
        print("👉 https://app.netlify.com/user/applications#personal-access-tokens\n")
        try:
            token = input("Enter your Netlify Personal Access Token: ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nAborted.")
            sys.exit(1)

    if not token:
        print("Error: No Netlify token provided. Aborting.")
        sys.exit(1)

    DEFAULT_SITE_ID = "eb0d061f-d6f8-4508-9a7b-24a61b949468"
    site_id = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("NETLIFY_SITE_ID", DEFAULT_SITE_ID)
    deploy_to_netlify(token, site_id)

