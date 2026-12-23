# Withu v2 automatic deployment

Updates pushed or merged into `dev` run the existing checks and builds, then deploy to https://v2.withu.sa. Other branches and merge requests run checks without changing the live site. A pipeline started manually on the protected deployment branch also deploys.

Checks use the project-specific `withu-v2-front-check` runner. Deployment uses the protected `withu-v2-front-deploy` runner and the root-owned `/usr/local/sbin/withu-v2-deploy` helper. The helper accepts only the current deployment-branch commit, exports its code directly from GitLab, and runs installs/builds as the application user. It never uses a job workspace as privileged deployment input.

Every release builds in a new directory under `/home/withu/apps/front/releases/` before the `source` symlink changes. Environment files and uploads are shared outside release directories. The service is `withu-v2-front`. Failed activation restores the prior release. An older pipeline never replaces a newer branch commit.

Backend schema updates have a PostgreSQL snapshot under `/var/lib/withu-v2-deploy/back/backup-*/database.dump`. The API is stopped during the snapshot/schema update to prevent concurrent writes. Schema setup never uses `--accept-data-loss` or `--force-reset`. Database changes are not automatically reversed; failed releases retain their snapshots for administrator recovery.

Release records are under `/var/lib/withu-v2-deploy/front/`. Environment values and runner credentials stay on the server. Changes to the privileged deploy helper must be reviewed and installed by a server administrator.

The frontend public web app and admin app are built and deployed together from the same release. The admin app is served under `/admin` on the public web domain. The backend manual Docker-based e2e job remains optional and needs a Docker executor; the automatic check/deploy runners use the shell executor.

## Admin on the shared domain

The admin app is built with `ADMIN_BASE_PATH=/admin` and runs as the `withu-v2-admin` systemd service on `127.0.0.1:4164`. Apache routes `/admin` before the public web catch-all and redirects `/admin` and `/admin/` to `/admin/ar/login`. Its public health route is `https://v2.withu.sa/admin/healthz`.

The production admin environment is `/home/withu/.config/withu-v2/admin.env`, with its own session secret, separate from the public web session. `API_URL` points to `https://v2.api.withu.sa` and `APP_URL` is the shared origin `https://v2.withu.sa`.

After both standalone builds are complete, the deploy helper changes the shared frontend release pointer, restarts the public web and admin services, and checks their health and login routes. A failed activation restores the prior pointer and restarts both services. The admin environment remains outside releases.
