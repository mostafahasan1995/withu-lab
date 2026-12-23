# Withu v2 automatic deployment

Updates pushed or merged into `develop` run the existing checks and builds, then deploy to https://v2.api.withu.sa. Other branches and merge requests run checks without changing the live site. A pipeline started manually on the protected deployment branch also deploys.

Checks use the project-specific `withu-v2-back-check` runner. Deployment uses the protected `withu-v2-back-deploy` runner and the root-owned `/usr/local/sbin/withu-v2-deploy` helper. The helper accepts only the current deployment-branch commit, exports its code directly from GitLab, and runs installs/builds as the application user. It never uses a job workspace as privileged deployment input.

Every release builds in a new directory under `/home/withu/apps/back/releases/` before the `source` symlink changes. Environment files and uploads are shared outside release directories. The service is `withu-v2-back`. Failed activation restores the prior release. An older pipeline never replaces a newer branch commit.

Backend schema updates have a PostgreSQL snapshot under `/var/lib/withu-v2-deploy/back/backup-*/database.dump`. The API is stopped during the snapshot/schema update to prevent concurrent writes. Schema setup never uses `--accept-data-loss` or `--force-reset`. Database changes are not automatically reversed; failed releases retain their snapshots for administrator recovery.

Release records are under `/var/lib/withu-v2-deploy/back/`. Environment values and runner credentials stay on the server. Changes to the privileged deploy helper must be reviewed and installed by a server administrator.

The frontend admin app is checked and built in CI but is not deployed by this workflow. The backend manual Docker-based e2e job remains optional and needs a Docker executor; the automatic check/deploy runners use the shell executor.
