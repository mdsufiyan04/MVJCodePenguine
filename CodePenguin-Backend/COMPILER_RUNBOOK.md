# CodePenguin Compiler Server — Runbook

> Judge0 Self-Hosted | EC2 + Docker + Nginx + SSL | Last updated: April 2026

---

## Server Reference

| Resource         | Value                                      |
|------------------|--------------------------------------------|
| **Domain**       | `compiler.codepenguin.tech`                |
| **IP (Elastic)** | `13.207.77.79`                                                   |
| **PEM Key**      | `C:\Users\garvl\OneDrive\Desktop\PEM Files\Coding.pem`|
| **EC2 Name**     | CodingEngine                               |
| **Current Type** | `t3.small` (scale to `t3.medium` for exams)|
| **OS**           | Ubuntu 24.04 LTS                           |
| **Judge0 Port**  | `2358` (internal only — Nginx proxies it)  |
| **Project Dir**  | `~/judge0-v1.13.1/`                        |
| **Used By**      | Both Beta and Production backends          |

---

## Architecture

```
Browser / Backend API
  ↓
DNS A record → 13.207.77.79
  ↓
AWS Security Group (80 + 443 only)
  ↓
Nginx (SSL termination + reverse proxy)
  ↓
Judge0 Docker Container (:2358, internal)
  ↓
  ├── judge0-server   (API)
  ├── judge0-workers  (code runners)
  ├── postgres        (job queue)
  └── redis           (message broker)
```

---

## SSH Into Server

```powershell
ssh -i "C:\Users\garvl\OneDrive\Desktop\New Pem Files\CodingServer.pem" ec2-user@13.207.77.79
```

> First time only: type `yes` when asked about fingerprint.

**Fix PEM permissions if SSH complains (run once as Admin in PowerShell):**
```powershell
icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Coding.pem" /inheritance:r
icacls "C:\Users\garvl\OneDrive\Desktop\PEM Files\Coding.pem" /grant:r "$($env:USERNAME):(R)"
```

---

## Useful Commands (on EC2)

```bash
# Check all Judge0 containers
docker ps

# Live logs
docker logs judge0-v1131-server-1 -f
docker logs judge0-v1131-workers-1 -f

# Restart Judge0
cd ~/judge0-v1.13.1
docker compose restart

# Stop Judge0
docker compose down

# Start Judge0
docker compose up -d

# Check resource usage
docker stats

# Nginx
sudo nginx -t                          # test config
sudo systemctl reload nginx            # reload (no downtime)
sudo tail -f /var/log/nginx/error.log  # error logs

# SSL
sudo certbot certificates              # check expiry (expires 2026-07-08)
sudo certbot renew --dry-run           # test auto-renewal
```

---

## Health Check

```bash
# From anywhere
curl https://compiler.codepenguin.tech/languages

# Expected: JSON array of 60+ programming languages
# Example: [{"id":45,"name":"Assembly (NASM 2.14.02)"},...]

# From inside the EC2
curl http://localhost:2358/languages
```

---

## Scaling for Exam Day

Judge0 is on `t3.small` for normal testing. Scale up before an exam:

```
AWS Console → EC2 → Select CodingEngine instance
→ Instance State → Stop
→ Actions → Instance Settings → Change Instance Type → t3.medium
→ Start
```

Scale back down after exam:
```
Stop → Change type → t3.small → Start
```

Same Elastic IP (`13.207.77.79`) stays attached — `compiler.codepenguin.tech` DNS never changes.

| When          | Instance   | RAM  | Cost/hr   |
|---------------|-----------|------|-----------|
| Testing       | t3.small  | 2 GB | $0.021    |
| Exam day      | t3.medium | 4 GB | $0.042    |

---

## Environment Config (Backend)

Both `.env.test` and `.env.prod` point to the same compiler server:

```env
JUDGE0_BASE_URL=https://compiler.codepenguin.tech
JUDGE0_API_KEY=
```

No API key needed — self-hosted with no auth.

---

## Full Setup From Scratch (New EC2)

### 1. Launch EC2
- AMI: Ubuntu 24.04 LTS
- Instance type: `t3.small`
- Storage: `20 GiB` gp3
- Security Group: ports 22, 80, 443

### 2. Attach Elastic IP
AWS Console → Elastic IPs → Allocate → Associate with instance

### 3. Add DNS Record
```
A record: compiler → <elastic-ip>
```

### 4. SSH In & Install Docker
```bash
ssh -i "C:\Users\garvl\OneDrive\Desktop\New Pem Files\CodingServer.pem" ec2-user@13.207.77.79

sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin unzip
sudo systemctl enable docker --now
sudo usermod -aG docker ubuntu
exit   # reconnect after this
```

### 5. Install Judge0
```bash
wget https://github.com/judge0/judge0/releases/download/v1.13.1/judge0-v1.13.1.zip
unzip judge0-v1.13.1.zip
cd judge0-v1.13.1

# Generate secure passwords
echo "REDIS_PASSWORD=$(openssl rand -hex 16)" >> judge0.conf
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" >> judge0.conf

# Start DB and cache first
docker compose up -d db redis
sleep 15

# Start everything
docker compose up -d

# Verify (should see 4 containers)
docker ps
```

### 6. Test Judge0
```bash
curl http://localhost:2358/languages | head -c 100
# Should return JSON of languages
```

### 7. Install Nginx + SSL
```bash
sudo apt install nginx certbot python3-certbot-nginx -y

sudo tee /etc/nginx/sites-available/compiler > /dev/null <<'EOF'
server {
    listen 80;
    server_name compiler.codepenguin.tech;

    location / {
        proxy_pass http://localhost:2358;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 60s;
        client_max_body_size 10M;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/compiler /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Add SSL (after DNS propagates)
sudo certbot --nginx -d compiler.codepenguin.tech --non-interactive --agree-tos -m otp.codepenguin@gmail.com
```

### 8. Final Verification
```bash
curl -I https://compiler.codepenguin.tech/languages
# Expected: HTTP/1.1 200 OK
```

---

## Known Issues

### ⚠️ cgroup v1 Required (Ubuntu 22.04+)

Judge0's `isolate` sandbox requires **cgroup v1** for memory sandboxing.
Ubuntu 22.04+ ships with **cgroup v2** (unified hierarchy) by default,
causing `status_id=13` on all submissions with this error in worker logs:

```
Failed to create control group /sys/fs/cgroup/memory/box-N/: No such file or directory
```

**One-time fix (requires reboot):**
```bash
sudo sed -i 's/GRUB_CMDLINE_LINUX=""/GRUB_CMDLINE_LINUX="systemd.unified_cgroup_hierarchy=0 cgroup_enable=memory swapaccount=1"/' /etc/default/grub
sudo update-grub
sudo reboot
```

After reboot, verify:
```bash
ls /sys/fs/cgroup/memory/  # should list directories
cd ~/judge0-v1.13.1 && docker compose up -d
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| SSH "permission denied" | Run `icacls` commands above |
| `curl localhost:2358` times out | `docker compose up -d` inside `~/judge0-v1.13.1` |
| 502 Bad Gateway | Judge0 containers not running → `docker ps` → `docker compose up -d` |
| 503 from Judge0 | Worker queue full (exam peak) → scale to t3.medium |
| **`status_id=13` on all submissions** | **cgroup v2 issue — apply grub fix in Known Issues above** |
| Container keeps crashing | `docker logs judge0-v1131-server-1 --tail 50` |
| Disk full | `docker system prune -af` (careful — removes stopped containers) |
| SSL expired | `sudo certbot renew` (auto-renewal should handle this) |
| EC2 IP changed | Attach Elastic IP in AWS Console |

---

## DNS Record

| Type | Host       | Value         | Purpose          |
|------|-----------|---------------|------------------|
| A    | `compiler` | `13.207.77.79` | Judge0 API       |

---

## Security Group Rules

| Port | Protocol | Purpose                        |
|------|----------|-------------------------------|
| 22   | TCP      | SSH                            |
| 80   | TCP      | HTTP (Nginx redirects to HTTPS)|
| 443  | TCP      | HTTPS                          |

**Port 2358 must NOT be open publicly.** Nginx proxies it internally.
