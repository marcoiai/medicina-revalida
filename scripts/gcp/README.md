# Deploy mais barato no GCP (single VM)

Este guia usa **1 VM e2-micro** com Nginx + Laravel (API) + React build estático.

## 1) Preparar VM

- Ubuntu 24.04 LTS
- Porta 80 e 443 liberadas no firewall
- DNS `A` apontando seu domínio para o IP da VM

## 2) Executar bootstrap (primeiro deploy)

No servidor, dentro do repositório:

```bash
APP_DOMAIN=app.seudominio.com \
LETSENCRYPT_EMAIL=voce@seudominio.com \
REPO_URL=https://github.com/SEU_USUARIO/medicina-valida.git \
REPO_BRANCH=main \
bash scripts/gcp/bootstrap_single_vm.sh
```

### Sem SSL no primeiro momento (opcional)

```bash
APP_DOMAIN=app.seudominio.com \
REPO_URL=https://github.com/SEU_USUARIO/medicina-valida.git \
SKIP_SSL=1 \
bash scripts/gcp/bootstrap_single_vm.sh
```

## 3) Redeploy (próximas versões)

```bash
APP_DOMAIN=app.seudominio.com \
REPO_BRANCH=main \
bash scripts/gcp/redeploy_single_vm.sh
```

## 4) Variáveis úteis

- `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (OAuth Google)
- `BACKEND_PORT` (default `8001`)
- `APP_ROOT` (default `/var/www/medicina-valida`)

## 5) Verificação

```bash
curl -i https://app.seudominio.com/api/questions/summary
sudo systemctl status medicina-valida-api
sudo journalctl -u medicina-valida-api -f
```
