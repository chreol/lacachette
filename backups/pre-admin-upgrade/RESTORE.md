# Restauration pré-mise à niveau Admin (`pre-admin-upgrade`)

Ce dossier contient les copies de sauvegarde (`.bak`) des fichiers existants avant l'ajout du tableau de bord CRM et du chat public dans `la-cachette`.

## Fichiers sauvegardés

| Sauvegarde | Fichier cible |
|---|---|
| `admin-page.tsx.bak` | `src/app/admin/page.tsx` |
| `AdminNav.tsx.bak` | `src/components/admin/AdminNav.tsx` |
| `api-admin-site-route.ts.bak` | `src/app/api/admin/site/route.ts` |
| `site-content.ts.bak` | `src/lib/site-content.ts` |
| `globals.css.bak` | `src/app/globals.css` |

## Restauration rapide (PowerShell)

Depuis `d:\VibeCode\La Cachette\la-cachette` :

```powershell
Copy-Item "backups/pre-admin-upgrade/admin-page.tsx.bak" "src/app/admin/page.tsx" -Force
Copy-Item "backups/pre-admin-upgrade/AdminNav.tsx.bak" "src/components/admin/AdminNav.tsx" -Force
Copy-Item "backups/pre-admin-upgrade/api-admin-site-route.ts.bak" "src/app/api/admin/site/route.ts" -Force
Copy-Item "backups/pre-admin-upgrade/site-content.ts.bak" "src/lib/site-content.ts" -Force
Copy-Item "backups/pre-admin-upgrade/globals.css.bak" "src/app/globals.css" -Force
```

## Suppression des nouveaux fichiers (optionnel)

Si vous souhaitez aussi supprimer les nouveaux fichiers CRM et Chat Public :

```powershell
Remove-Item -Recurse -Force `
  "src/lib/crm-store.ts", `
  "src/lib/crm-types.ts", `
  "src/app/api/crm", `
  "src/app/api/chat", `
  "src/app/admin/crm", `
  "src/app/chat", `
  "src/components/admin/CrmDashboard.tsx", `
  "src/components/admin/WorkerDetailModal.tsx", `
  "src/components/chat/PublicWorkerChat.tsx" `
  -ErrorAction SilentlyContinue
```

## Restauration via Git (alternative)

```bash
git status
git checkout -- src/app/admin/page.tsx src/components/admin/AdminNav.tsx src/app/api/admin/site/route.ts src/lib/site-content.ts src/app/globals.css
```
