# CodePenguin — Log Commands Cheatsheet

---

## Step 1: SSH Into Server

### Beta / Test Server
```powershell
ssh -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-beta.pem" ubuntu@3.6.51.234
```

### Production Server
```powershell
ssh -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Backend-prod.pem" ubuntu@52.66.43.233
```

### Compiler / Judge0 Server
```powershell
ssh -i "C:\Users\garvl\OneDrive\Desktop\PEM Files\Coding.pem" ubuntu@13.207.77.79
```

---

## Step 2: Check Logs (run inside the server)

### Backend API Logs

```bash
# Live logs (follow mode — Ctrl+C to stop)
docker logs codepenguin-test -f          # beta
docker logs codepenguin-prod -f          # prod

# Last 50 lines only
docker logs codepenguin-test --tail 50   # beta
docker logs codepenguin-prod --tail 50   # prod

# Last 100 lines + follow
docker logs codepenguin-test --tail 100 -f
docker logs codepenguin-prod --tail 100 -f
```

---

### Judge0 / Compiler Logs (on Compiler Server)

```bash
# API server logs
docker logs judge0-v1131-server-1 -f
docker logs judge0-v1131-server-1 --tail 50

# Worker logs (code execution)
docker logs judge0-v1131-workers-1 -f
docker logs judge0-v1131-workers-1 --tail 50

# DB logs
docker logs judge0-v1131-db-1 --tail 30

# Redis logs
docker logs judge0-v1131-redis-1 --tail 30
```

---

### Nginx Logs (on any server)

```bash
# Access log (all requests)
sudo tail -f /var/log/nginx/access.log

# Error log (500s, 502s, SSL errors)
sudo tail -f /var/log/nginx/error.log

# Last 50 error lines
sudo tail -50 /var/log/nginx/error.log
```

---

## Container Status Check

```bash
# Are all containers running?
docker ps

# Including stopped containers
docker ps -a

# Resource usage (CPU + RAM live)
docker stats
```

---

## Quick Health Checks (no SSH needed)

```bash
# From your local machine or browser:

# Beta backend
curl https://beta-api.codepenguin.tech/health

# Prod backend
curl https://api.codepenguin.tech/health

# Judge0 compiler
curl https://compiler.codepenguin.tech/languages | head -c 100
```

Expected responses:
- Backend: `{"status":"ok","message":"CodePenguin API running"}`
- Judge0: `[{"id":45,"name":"Assembly...`

---

## Server Summary

| Server    | IP             | SSH Key                              | Log Command                              |
|-----------|----------------|--------------------------------------|------------------------------------------|
| Beta      | `3.6.51.234`   | `Backend-beta.pem`                   | `docker logs codepenguin-test -f`        |
| Prod      | `52.66.43.233` | `Backend-prod.pem`                   | `docker logs codepenguin-prod -f`        |
| Compiler  | `13.207.77.79` | `Coding.pem`                         | `docker logs judge0-v1131-server-1 -f`   |
