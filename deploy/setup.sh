#!/usr/bin/env bash
# AMSA one-command server setup for Ubuntu 22.04 / 24.04 (Oracle Cloud Always Free, x86 or Arm).
#
# Usage (run from inside the AMSA folder on the server):
#   sudo bash deploy/setup.sh amsa.me you@example.com
#
# What it does (safe to run again; later runs update the app and keep all data):
#   1. Adds a swap file on small machines, installs Node.js 22, Caddy, SQLite tools and a firewall rule set
#   2. Copies the app to /opt/amsa and keeps data in /var/lib/amsa (database, keys, providers.json)
#   3. Creates the "amsa" systemd service (starts on boot, restarts if it crashes)
#   4. Configures Caddy for HTTPS on your domain (free Let's Encrypt certificate, auto-renewed)
#   5. Opens ports 80/443 in the server's own firewall (Oracle images block them by default)
#   6. Schedules a daily database backup to /var/backups/amsa (keeps 14 days)
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
if [[ -z "$DOMAIN" || -z "$EMAIL" ]]; then
  echo "Usage: sudo bash deploy/setup.sh <your-domain> <your-email>"
  echo "Example: sudo bash deploy/setup.sh amsa.me komesh@example.com"
  exit 1
fi
if [[ $EUID -ne 0 ]]; then echo "Please run with sudo."; exit 1; fi

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR=/opt/amsa
DATA_DIR=/var/lib/amsa
BACKUP_DIR=/var/backups/amsa
ENV_FILE=/etc/amsa.env
step() { echo; echo "==> $*"; }

[[ -f "$SRC/server.js" ]] || { echo "Run this from the AMSA folder (server.js not found in $SRC)."; exit 1; }

# 1. Swap (helps the 1 GB AMD micro machine)
if [[ $(awk '/MemTotal/ {print $2}' /proc/meminfo) -lt 2000000 ]] && ! swapon --show | grep -q /swapfile; then
  step "Adding a 2 GB swap file"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

step "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg rsync sqlite3 debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

# Node.js 22 (AMSA needs 22.13+ for the built-in SQLite module)
need_node=1
if command -v node >/dev/null; then
  v=$(node -p 'process.versions.node')
  IFS=. read -r maj min _ <<<"$v"
  if (( maj > 22 || (maj == 22 && min >= 13) )); then need_node=0; fi
fi
if (( need_node )); then
  step "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
echo "Node $(node -v)"

# Caddy (HTTPS reverse proxy)
if ! command -v caddy >/dev/null; then
  step "Installing Caddy"
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

# 2. App files and data folder
step "Copying AMSA to $APP_DIR"
id amsa >/dev/null 2>&1 || useradd --system --home "$DATA_DIR" --shell /usr/sbin/nologin amsa
mkdir -p "$APP_DIR" "$DATA_DIR" "$BACKUP_DIR"
rsync -a --delete \
  --exclude '.git' --exclude 'data/' --exclude 'training/node_modules' --exclude 'training/data' \
  --exclude 'tests/' --exclude '*.zip' \
  "$SRC/" "$APP_DIR/"
# Move an existing local data folder (e.g. from testing) into place, without overwriting
if [[ -d "$SRC/data" && ! -f "$DATA_DIR/amsa.db" ]]; then cp -n "$SRC"/data/* "$DATA_DIR"/ 2>/dev/null || true; fi
[[ -f "$DATA_DIR/providers.json" || ! -f "$APP_DIR/providers.example.json" ]] || cp "$APP_DIR/providers.example.json" "$DATA_DIR/providers.json.example"
chown -R root:root "$APP_DIR"; chmod -R go-w "$APP_DIR"
chown -R amsa:amsa "$DATA_DIR"; chmod 750 "$DATA_DIR"

# Settings: generate the admin token once, keep it on later runs
if [[ ! -f "$ENV_FILE" ]]; then
  step "Creating $ENV_FILE"
  ADMIN_TOKEN=$(openssl rand -hex 24)
  cat > "$ENV_FILE" <<EOF
PORT=3000
DATA_DIR=$DATA_DIR
ADMIN_TOKEN=$ADMIN_TOKEN
VAPID_SUBJECT=mailto:$EMAIL
NODE_ENV=production
EOF
  NEW_TOKEN=1
else
  NEW_TOKEN=0
  sed -i "s|^VAPID_SUBJECT=.*|VAPID_SUBJECT=mailto:$EMAIL|" "$ENV_FILE"
fi
chown root:amsa "$ENV_FILE"; chmod 640 "$ENV_FILE"

# 3. systemd service
step "Creating the amsa service"
cat > /etc/systemd/system/amsa.service <<EOF
[Unit]
Description=AMSA - Artificial Mental State Analyzer
After=network-online.target
Wants=network-online.target

[Service]
User=amsa
Group=amsa
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=$(command -v node) $APP_DIR/server.js
Restart=always
RestartSec=3
# Hardening: the app can only write to its data folder
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA_DIR
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictSUIDSGID=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable amsa >/dev/null
systemctl restart amsa

# 4. Caddy for HTTPS
step "Configuring HTTPS for $DOMAIN"
cat > /etc/caddy/Caddyfile <<EOF
{
  email $EMAIL
}

$DOMAIN {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}

www.$DOMAIN {
  redir https://$DOMAIN{uri} permanent
}
EOF
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable caddy >/dev/null
systemctl reload caddy || systemctl restart caddy

# 5. Server firewall: Oracle Ubuntu images reject everything except SSH, so allow web traffic
step "Opening ports 80 and 443 in the server firewall"
for p in 80 443; do
  iptables -C INPUT -p tcp --dport $p -m state --state NEW -j ACCEPT 2>/dev/null || \
    iptables -I INPUT 5 -p tcp --dport $p -m state --state NEW -j ACCEPT 2>/dev/null || \
    iptables -I INPUT -p tcp --dport $p -m state --state NEW -j ACCEPT
done
# Keep port 3000 private (only Caddy on this machine may use it)
iptables -C INPUT -p tcp --dport 3000 ! -s 127.0.0.1 -j DROP 2>/dev/null || iptables -I INPUT -p tcp --dport 3000 ! -s 127.0.0.1 -j DROP
netfilter-persistent save >/dev/null

# 6. Daily backup at 02:30 server time, keep 14 days
step "Scheduling daily backups to $BACKUP_DIR"
cat > /usr/local/bin/amsa-backup <<EOF
#!/usr/bin/env bash
set -euo pipefail
d=\$(date +%F)
mkdir -p $BACKUP_DIR/\$d
sqlite3 $DATA_DIR/amsa.db ".backup '$BACKUP_DIR/\$d/amsa.db'"
cp -a $DATA_DIR/secret.key $DATA_DIR/vapid.json $BACKUP_DIR/\$d/ 2>/dev/null || true
[ -f $DATA_DIR/providers.json ] && cp -a $DATA_DIR/providers.json $BACKUP_DIR/\$d/ || true
chmod -R go-rwx $BACKUP_DIR/\$d
find $BACKUP_DIR -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
EOF
chmod 750 /usr/local/bin/amsa-backup
echo "30 2 * * * root /usr/local/bin/amsa-backup" > /etc/cron.d/amsa-backup
chmod 644 /etc/cron.d/amsa-backup

# Health check
step "Checking the app"
ok=0
for _ in $(seq 1 15); do
  if curl -fsS http://127.0.0.1:3000/ >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
echo
if (( ok )); then
  echo "AMSA is running."
else
  echo "AMSA did not respond yet. See the log with:  journalctl -u amsa -n 50 --no-pager"
fi
echo "Open:        https://$DOMAIN   (the HTTPS certificate can take a minute the first time)"
echo "Admin page:  https://$DOMAIN/admin.html"
if (( NEW_TOKEN )); then
  echo
  echo "Your admin token (save it in a password manager, it is shown only once):"
  echo "    $(grep ^ADMIN_TOKEN "$ENV_FILE" | cut -d= -f2)"
  echo "It is stored in $ENV_FILE if you ever need it again (sudo cat $ENV_FILE)."
fi
echo
echo "Useful commands:"
echo "  sudo systemctl status amsa          # is it running?"
echo "  sudo journalctl -u amsa -f          # live log"
echo "  sudo bash deploy/setup.sh $DOMAIN $EMAIL   # update after copying new code"
echo "  sudo /usr/local/bin/amsa-backup     # back up right now"
