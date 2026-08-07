# CodePenguin Backend — Deployment Runbook

> EC2 + Docker + Nginx + SSL | Last updated: March 2026

---

## Server Reference

| Environment | IP | Domain | PEM Key | Compose File | Env File |
|---|---|---|---|---|---|
| **Test/Beta** | `3.6.51.234` | `beta-api.codepenguin.tech` | `Backend-beta.pem` | `docker-compose.test.yml` | `.env.test` |
| **Production** | `52.66.43.233` | `api.codepenguin.tech` | `Backend-prod.pem` | `docker-compose.prod.yml` | `.env.prod` |

| Resource | Value |
|---|---|
| Docker Hub image | `garv0108/codepenguin-backend` |
| Container (test) | `codepenguin-test` |
| Container (prod) | `codepenguin-prod` |
| Node.js port | `5000` (internal only — never open publicly) |
| PEM location | `C:\Users\garvl\OneDrive\Desktop\PEM Files\` |
| Project folder on server | `~/codepenguin/` |

---

## Architecture

```
Browser
  ↓
DNS A record  →  EC2 IP
  ↓
AWS Security Group (80 + 443 only)
  ↓
Nginx (SSL termination + reverse proxy)
  ↓
Docker Container (Node.js :5000, internal)
  ↓
PostgreSQL (Neon, external — injected via .env at runtime)
```

**Golden Rule:** `.env` files are NEVER baked into the Docker image. Always injected at runtime via `env_file` in docker-compose.

---

## SSH Into Servers

```powershell
# Test/Beta
ssh -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-beta.pem" ubuntu@3.6.51.234

# Production
ssh -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-prod.pem" ubuntu@52.66.43.233
```

> First time: type `yes` when asked about fingerprint.

**Fix .pem permissions if SSH complains (run once in PowerShell as Admin):**
```powershell
icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-beta.pem" /inheritance:r
icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-beta.pem" /grant:r "$($env:USERNAME):(R)"

icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-prod.pem" /inheritance:r
icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-prod.pem" /grant:r "$($env:USERNAME):(R)"
```

---

## Routine Deployment (Every Code Push)

CI/CD via GitHub Actions handles this automatically on push to `main`:

1. Builds Docker image → pushes to `garv0108/codepenguin-backend:latest`
2. SSHs into test server → `docker compose pull` + `up -d`
3. Hits `https://beta-api.codepenguin.tech/health` — must return `{"status":"ok"}`
4. Prod deploy: manual trigger in GitHub Actions UI (check "Deploy to PRODUCTION")

**If you need to manually redeploy on a server:**
```bash
cd ~/codepenguin
docker pull garv0108/codepenguin-backend:latest
docker compose -f docker-compose.test.yml up -d --force-recreate   # test
docker compose -f docker-compose.prod.yml up -d --force-recreate   # prod
```

---

## Copying Files to Servers

```powershell
# Upload docker-compose.test.yml to TEST server
scp -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-beta.pem" `
  "C:\Users\garvl\OneDrive\Desktop\CodePenguin-Backend\docker-compose.test.yml" `
  ubuntu@3.6.51.234:~/codepenguin/docker-compose.test.yml

# Upload docker-compose.prod.yml to PROD server
scp -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-prod.pem" `
  "C:\Users\garvl\OneDrive\Desktop\CodePenguin-Backend\docker-compose.prod.yml" `
  ubuntu@52.66.43.233:~/codepenguin/docker-compose.prod.yml
```

> Run `scp` from LOCAL PowerShell — not from inside SSH.

---

## Nginx Configs (on servers)

**Test server** (`/etc/nginx/sites-enabled/`):
```nginx
server {
    listen 443 ssl;
    server_name beta-api.codepenguin.tech;

    ssl_certificate /etc/letsencrypt/live/beta-api.codepenguin.tech/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/beta-api.codepenguin.tech/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
server {
    listen 80;
    server_name beta-api.codepenguin.tech;
    return 301 https://$host$request_uri;
}
```

**Prod server** — HTTP only so far, run certbot to add SSL:
```bash
sudo certbot --nginx -d api.codepenguin.tech
```

---

## Health Check Endpoints

```bash
# Test (public)
curl https://beta-api.codepenguin.tech/health

# Prod (public)
curl https://api.codepenguin.tech/health

# Direct container (from inside EC2)
curl http://localhost:5000/health

# Expected response:
# {"status":"ok","message":"CodePenguin API running"}
```

---

## Useful Commands (on EC2)

```bash
# Container status
docker ps
docker ps -a

# Live logs
docker logs codepenguin-test -f        # test
docker logs codepenguin-prod -f        # prod

# Restart container
docker compose -f docker-compose.test.yml restart
docker compose -f docker-compose.prod.yml restart

# Enter container shell
docker exec -it codepenguin-test sh
docker exec -it codepenguin-prod sh

# Clean up old images
docker system prune -af

# Nginx
sudo nginx -t                          # test config
sudo systemctl reload nginx            # reload (no downtime)
sudo tail -f /var/log/nginx/error.log  # error logs

# SSL
sudo certbot certificates              # check expiry
sudo certbot renew --dry-run           # test auto-renewal
```

---

## One-Time Server Setup (New EC2)

```bash
# 1. Update
sudo apt update && sudo apt upgrade -y

# 2. Install Docker (official repo — includes Compose plugin)
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo systemctl enable docker --now
sudo usermod -aG docker ubuntu
exit  # reconnect SSH after this

# 3. Verify Docker + Compose
docker --version
docker compose version

# 4. Install Nginx
sudo apt install nginx -y
sudo systemctl enable nginx --now

# 5. Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# 6. Create project folder
mkdir -p ~/codepenguin
cd ~/codepenguin

# 7. Add .env file (never commit this)
nano .env.prod   # or .env.test

# 8. Upload docker-compose file from local machine (see scp commands above)

# 9. Start container
docker compose -f docker-compose.prod.yml up -d

# 10. Enable SSL
sudo certbot --nginx -d api.codepenguin.tech
```

---

## DNS Records (codepenguin.tech)

| Type | Host | Value | Purpose |
|---|---|---|---|
| A | `beta-api` | `3.6.51.234` | Test backend |
| A | `api` | `52.66.43.233` | Prod backend |

> Attach Elastic IPs in AWS Console so IPs don't change on EC2 restart.

---

## Security Group Rules (both servers)

| Port | Protocol | Purpose |
|---|---|---|
| 22 | TCP | SSH |
| 80 | TCP | HTTP (Nginx redirects to HTTPS) |
| 443 | TCP | HTTPS |

**Port 5000 must NOT be open publicly.** Docker only binds it internally.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| SSH "permission denied" | Run `icacls` commands (see above) |
| Health check 404 | Container running old image → `docker pull` + `force-recreate` |
| 502 Bad Gateway | Container not running → `docker compose up -d` |
| Certbot fails | `server_name` must exactly match domain |
| Container keeps restarting | `docker logs --tail 50 codepenguin-prod` |
| Disk full | `docker system prune -af` |
| EC2 IP changed | Attach Elastic IP in AWS Console |
| `docker-compose.yml` not found | Upload via `scp` from local machine |
