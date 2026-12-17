# Deployment Guide — Ubuntu LXC (Proxmox) + Cloudflare Tunnel

This guide covers deploying **Dead Protocol** (both the Vite browser frontend and the Node.js WebSocket multiplayer server on branch `online_maybe`) to a fresh **Ubuntu LXC container on Proxmox**, exposed publicly over HTTPS + WSS on your own domain via **Cloudflare Tunnels (`cloudflared`)**.

---

## 1. Production Hosting Readiness (Implemented in Repo)

- **Single-Origin Static + WebSocket Serving (`src/server/index.ts`):** The Node.js server serves the built Vite `dist/` bundle directly (`index.html` with `Cache-Control: no-cache`, hashed `/assets/*` with `Cache-Control: public, max-age=31536000, immutable`, path-traversal protection, SPA fallback) alongside `/health` and `/ws` on `http://127.0.0.1:8080`. Because Cloudflare Tunnel handles TLS, HTTP/2 & HTTP/3, Brotli/Gzip, and edge caching, **no Nginx daemon is required inside the container**.
- **Automatic `wss://` Resolution (`src/client/net/SocketClient.ts`):** Resolves `wss://<current-host>/ws` automatically when loaded over `https://` with zero hardcoded URLs and no `VITE_WS_URL` override needed.
- **Cloudflare Proxy & WebSocket Hardening (`src/server/index.ts` & `src/client/net/SocketClient.ts`):**
  - Client sends `{ type: 'ping' }` every 2 seconds (well within Cloudflare's ~100s WebSocket idle timeout).
  - Server enforces `maxPayload: 64 KB` and runs a 25-second protocol-level `ws.ping()` / `pong` sweep to clean up half-open sockets behind proxies/mobile networks.
  - Clean user-facing disconnect error copy (`Multiplayer server unreachable. Please try again in a moment.`).
- **Clean Git Hygiene (`.gitignore`):** `node_modules/`, `dist/`, `dist-server/`, `.env`, and editor folders are ignored and untracked so `git pull` + `npm ci` + `npm run build` on Ubuntu stays conflict-free.

---

## 2. Architecture Overview

```text
Players (HTTPS + WSS on yourdomain.com)
   │
   ▼
Cloudflare Edge (SSL/TLS, HTTP/2 & HTTP/3, Brotli, WebSockets)
   │  (Outbound encrypted tunnel — no open inbound ports on Proxmox)
   ▼
Ubuntu LXC Container
 ├── cloudflared.service ──► http://127.0.0.1:8080
 └── dead-protocol.service (Node.js 22 LTS)
       ├── GET  / & /assets/*  → Vite production bundle (dist/)
       ├── GET  /health        → JSON server health & active room stats
       └── WS   /ws            → Authoritative 30 Hz Co-op server
```

> **Prerequisite:** Push the `online_maybe` branch from your dev machine to your Git remote (GitHub, GitLab, Gitea, etc.) before cloning onto the container.

---

## 3. Step-by-Step Setup (Empty Ubuntu LXC Container)

### Step 1: Base System Prep & Dedicated User
Run inside the fresh Ubuntu LXC shell (as `root`):

```bash
apt update && apt upgrade -y
apt install -y curl git ca-certificates gnupg sudo

# Create a dedicated non-root user (with home dir for git/npm cache)
useradd -m -s /bin/bash zombies

# Create the install directory owned by the zombies user
mkdir -p /opt/dead-protocol
chown zombies:zombies /opt/dead-protocol
```

---

### Step 2: Install Node.js 22 LTS (System-Wide via NodeSource)
Install **Node.js 22 LTS** system-wide (matches `@types/node` `^22.13.10` and Vite 6) so `systemd` resolves `/usr/bin/node` reliably without `nvm` PATH issues:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Verify versions (expect Node v22.x and npm v10.x+)
node -v
npm -v
```

---

### Step 3: Clone Repository, Configure `.env`, and Build
Switch to the `zombies` user:

```bash
su - zombies
```

Clone the repository and check out the multiplayer branch:

```bash
git clone -b online_maybe <YOUR_GIT_REPO_URL> /opt/dead-protocol
cd /opt/dead-protocol
```

> **If your repository is private:**
> - **SSH Deploy Key (Recommended):** Run `ssh-keygen -t ed25519 -C "proxmox-dead-protocol"` as user `zombies`, copy `~/.ssh/id_ed25519.pub`, add it as a read-only **Deploy Key** in your Git host's repo settings, and clone with `git@github.com:<user>/<repo>.git`.
> - **HTTPS PAT Alternative:** Clone with `https://<TOKEN>@github.com/<user>/<repo>.git` using a fine-grained read-only token scoped to this repo.

Create `/opt/dead-protocol/.env`:

```bash
cat <<'EOF' > /opt/dead-protocol/.env
NODE_ENV=production
HOST=127.0.0.1
PORT=8080
EOF
```

> **Note:** Leave `VITE_WS_URL` unset so the client automatically connects to `wss://<your-domain>/ws` on the same origin.

Install dependencies and run the production build for both client (`dist/`) and server (`dist-server/`):

```bash
npm ci
npm run build
```

Verify both build artifacts exist, then exit back to `root`:

```bash
ls -la dist/index.html dist-server/server/index.js
exit
```

---

### Step 4: Reverse Proxy (Optional — Only If Not Serving `dist/` From Node)
- **Recommended (Node serves `dist/` directly):** Skip this step. `cloudflared` connects directly to `http://127.0.0.1:8080`.
- **Alternative (Nginx loopback reverse proxy, zero server code edits):**

```bash
apt install -y nginx

cat <<'EOF' > /etc/nginx/sites-available/dead-protocol
server {
    listen 127.0.0.1:80;
    server_name _;

    root /opt/dead-protocol/dist;
    index index.html;

    location /ws {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location /health {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location / {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ /index.html;
    }
}
EOF

rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/dead-protocol /etc/nginx/sites-enabled/dead-protocol
nginx -t && systemctl enable --now nginx
```

*(If using Nginx, point your Cloudflare Tunnel Public Hostname in Step 6 to `http://127.0.0.1:80` instead of `http://127.0.0.1:8080`.)*

---

### Step 5: Process Management with `systemd`
As `root`, create `/etc/systemd/system/dead-protocol.service`:

```bash
cat <<'EOF' > /etc/systemd/system/dead-protocol.service
[Unit]
Description=Dead Protocol 2D Zombies Co-op Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=zombies
Group=zombies
WorkingDirectory=/opt/dead-protocol
EnvironmentFile=/opt/dead-protocol/.env
ExecStart=/usr/bin/node /opt/dead-protocol/dist-server/server/index.js
Restart=always
RestartSec=3
StandardOutput=journal
StandardError=journal
SyslogIdentifier=dead-protocol

# Basic service hardening
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadOnlyPaths=/opt/dead-protocol

[Install]
WantedBy=multi-user.target
EOF
```

Enable and start the service:

```bash
systemctl daemon-reload
systemctl enable --now dead-protocol
```

**Useful `systemd` & `journalctl` commands:**

```bash
# Service status
systemctl status dead-protocol

# Live logs
journalctl -u dead-protocol -f

# Last 50 log lines
journalctl -u dead-protocol -n 50 --no-pager

# Restart service
systemctl restart dead-protocol
```

---

### Step 6: Cloudflare Tunnel (`cloudflared`) Setup
Install `cloudflared` from Cloudflare's official apt repository (as `root`):

```bash
mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
  | tee /etc/apt/sources.list.d/cloudflared.list

apt update && apt install -y cloudflared
cloudflared --version
```

#### Create & Bind the Tunnel in Cloudflare Zero Trust
1. Open **Cloudflare Zero Trust Dashboard** → **Networks** → **Tunnels** → **Create a tunnel**.
2. Select **Cloudflared**, give it a name (e.g. `proxmox-dead-protocol`), and click **Save tunnel**.
3. Choose **Debian / Ubuntu**, copy the install command containing your tunnel token, and run it in the LXC as `root`:
   ```bash
   cloudflared service install <YOUR_TUNNEL_TOKEN>
   ```
   *(This installs and enables `cloudflared.service` to start automatically on boot.)*
4. Click **Next** and add a **Public Hostname**:
   - **Subdomain:** e.g. `zombies` (or blank for root domain)
   - **Domain:** `<your-domain.com>`
   - **Path:** *(leave empty)*
   - **Service Type:** `HTTP`
   - **URL:** `127.0.0.1:8080` *(or `127.0.0.1:80` if using the optional Nginx setup)*
5. Click **Save tunnel**. Cloudflare creates the proxied DNS CNAME record automatically.

#### Cloudflare Zone Settings to Verify (for WebSockets)
In your regular **Cloudflare Dashboard** for `<your-domain.com>`:
- **Network → WebSockets:** **ON**
- **SSL/TLS → Overview:** **Full** or **Full (Strict)**
- **SSL/TLS → Edge Certificates → Always Use HTTPS:** **ON** (ensures browsers always load `https://` and connect over `wss://`)
- **Caching → Cache Rules:** Do **not** configure "Cache Everything" for `/ws` or `/health` (default Cloudflare caching caches static `/assets/*` safely without affecting `/ws` or `/health`).

---

## 4. Maintenance: One-Command Update Script

Create `/opt/dead-protocol/update.sh` (as `root`):

```bash
cat <<'EOF' > /opt/dead-protocol/update.sh
#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/dead-protocol"
BRANCH="online_maybe"

echo "[1/4] Pulling latest code on branch ${BRANCH}..."
sudo -u zombies git -C "$APP_DIR" fetch origin
sudo -u zombies git -C "$APP_DIR" checkout "$BRANCH"
sudo -u zombies git -C "$APP_DIR" pull --ff-only origin "$BRANCH"

echo "[2/4] Installing dependencies..."
sudo -u zombies npm --prefix "$APP_DIR" ci

echo "[3/4] Building client and server..."
sudo -u zombies npm --prefix "$APP_DIR" run build

echo "[4/4] Restarting dead-protocol service..."
systemctl restart dead-protocol
sleep 1

echo "Verifying local health endpoint..."
curl -fsS http://127.0.0.1:8080/health && echo ""
echo "Update complete."
EOF

chmod +x /opt/dead-protocol/update.sh
```

To deploy future updates after pushing to Git:

```bash
sudo /opt/dead-protocol/update.sh
```

---

## 5. Step-by-Step Verification Checklist

1. **Local Health & Static Serving Check (inside LXC):**
   ```bash
   # Expected: {"ok":true,"service":"dead-protocol-coop-server","rooms":0,"players":0,"uptimeSec":...}
   curl -fsS http://127.0.0.1:8080/health && echo ""

   # Expected: HTTP/1.1 200 OK with text/html (or check 127.0.0.1:80 if using Nginx)
   curl -I http://127.0.0.1:8080/
   ```
2. **Service & Tunnel Status (inside LXC):**
   ```bash
   systemctl is-active dead-protocol cloudflared
   journalctl -u dead-protocol -n 20 --no-pager
   journalctl -u cloudflared -n 20 --no-pager
   ```
   Confirm `dead-protocol` is listening on `127.0.0.1:8080` and `cloudflared` shows registered tunnel connections.
3. **End-to-End Public Domain Test (Browser):**
   - Visit `https://<your-domain>/health` → confirm JSON health output over HTTPS.
   - Visit `https://<your-domain>/` → verify Homescreen renders both maps and **Solo Offline** plays smoothly.
   - Open `https://<your-domain>/` in **two browser tabs or two devices** (e.g. desktop + phone on cellular):
     1. Select **Online Co-op (2–4P)** on both.
     2. Create a room on Device 1, join with the 4-letter code on Device 2, toggle **Ready**, and click **Start Match**.
     3. Open **DevTools → Network → WS** filter: verify a single connection to `wss://<your-domain>/ws` with status **`101 Switching Protocols`**, live ping ms in the HUD, and responsive co-op gameplay.
