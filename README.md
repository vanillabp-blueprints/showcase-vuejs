# showcase-vuejs - Story Workspace `sonnet-2`

DevContainer workspace with worktrees of all showcase-vuejs repositories.

## First-time setup (once after the container starts)

1. **Pick a project JDK**
   File → Project Structure → SDK → choose any `21` entry
   (they all point at the same JDK; the auto-pin sometimes misses due to a
   JetBrains remote-dev quirk with symlinked paths).
2. **Maven full reload**
   Maven tool window → **Reload All Maven Projects**.
   Use the entry with the **red** icon (force reload), not the regular one
   above it -- the red variant re-resolves everything from scratch.
3. **Verify the IntelliJ Docker integration** so the gutter Play buttons appear
   in `vanillabp-business-cockpit/development/docker-compose.yaml`.
   IntelliJ 2026.1 auto-detects the
   in-container Docker daemon and registers a "Docker in Docker" connection;
   the other endpoint options (Unix Socket, TCP, SSH) are intentionally
   greyed out in this mode. To confirm it works:
   - `Settings → Build, Execution, Deployment → Docker` → click
     **Docker in Docker**. (The connection-status panel may stay blank --
     that's a 2026.1 cosmetic bug, the connection is fine if the next step
     works.)
   - Open `View → Tool Windows → Services` (Mac `⌘8`) → you should see a
     **Docker** node with the currently running containers under it. If
     yes, the daemon link is alive.

   **If gutter Play buttons in `compose.yaml` are still missing:**
   The Spawn auto-installs the full marketplace **Docker** plus **YAML**
   plugins via `customizations.jetbrains.plugins` -- normally that's
   enough to surface Compose file-type registration + per-service gutter
   actions. If a Marketplace download failed on first backend connect,
   the symptoms below appear; the fixes restore the missing pieces.
   - `Settings → Editor → File Types` → check whether **Docker Compose**
     appears in the "Recognized File Types" list with patterns
     `compose.yml`, `compose.yaml`, `docker-compose.yml`,
     `docker-compose.yaml`. If the entry is missing entirely, the Compose
     subfeature of the Docker plugin isn't active in this backend.
   - Workaround that always works: `Run → Edit Configurations… → + →
     Docker → Docker Compose`, pick `environments/local/compose.yaml`
     as the source file, save. The run-config then appears in the run
     dropdown and via right-click on `compose.yaml`.
   - Last resort: `File → Repair IDE → Rescan project indexes`, or
     `File → Invalidate Caches… → Invalidate and Restart`. This re-runs
     plugin registration on next startup.
4. **Activate Claude**
   Open Claude-Code terminal. Enter command `/login` which shows up an URL. Copy
   that URL into the browser in which you are already logged in and confirm
   the usage. As a result a code is provided which can be copied into the terminal.
   After entering the code, the login must be completed with the "enter" key.

## Optional: format-on-save

The spawn deliberately does **not** preconfigure any "Actions on Save" so
that your formatting workflow stays whatever you prefer. The team uses
**Spotless** as the source of truth (run `mvn spotless:apply` before
commit; CI rejects unformatted code). On top of that you can pick one of:

- **IntelliJ built-in reformat + optimize-imports on save** (closest to host
  workflow without a Maven invocation). Open `Settings → Tools → Actions on
  Save`, tick `Reformat code` and `Optimize imports on save`. For
  byte-identical output to Spotless install the **Adapter for Eclipse Code
  Formatter** plugin and point it at `vanillabp-spi-for-java/formatting_conventions.xml`
  in its settings panel.
- **Spotless Applier plugin** (the host workflow): currently broken in the
  ijent-based Dev Container mode used by Gateway 2025.x / 2026.x -- the plugin
  passes Eel virtual paths into the in-container `mvn` and crashes on EDT
  during its on-save listener init. Use the IntelliJ-built-in route above
  for now; an upstream fix is in flight.
- **Manual only**: keep saves untouched, run `mvn spotless:apply` before
  commit. CI applies the same check, so as long as it passes there your
  workflow is fine.

If you don't care, do nothing -- the workspace works without any of these.

## Running the stack locally

Order matters; later steps depend on earlier services being up:

2. Start **MongoDB**:
   ```shell
   cd vanillabp-business-cockpit/development
   docker compose up -d
   ```
3. Run **BusinessCockpitSimulator**.
4. Run **BusinessCockpit**.

## Graphical browsing -- IntelliJ Database tool (SSH tunnel)

IntelliJ's Database tool can't introspect the in-container DB directly in
ijent Dev Container mode (it execs the host JBR path inside the container ->
ENOENT). Route it through the sshd this container runs instead:

1. Make sure `2222` is in `HOST_PORTS` in `dev-containers/devcontainers-config.json` and
   you spawned the workspace after adding it (so `2222+offset` is published
   to the host). This workspace's host SSH port is **2222+30000 =
   32222**.
3. **SSH/SSL** tab → `Use SSH tunnel`:
   - Host `localhost`, Port `32222`, User `vscode`
   - Auth type `Key pair` → your host private key (e.g.
     `~/.ssh/id_ed25519`), or `OpenSSH config and authentication agent`.
4. **General** tab → Host `127.0.0.1`, Port `27017`, User/Password
   `business-cockpit`, Database `business-cockpit`. The host/port here are
   resolved **from the container's side of the tunnel**, so `127.0.0.1`
   means the dev container.
5. **MongoDB replica set: force a direct connection.** The dev MongoDB is a
   single-node replica set that advertises its members as `localhost:27017`.
   Over the tunnel that address points at *your host machine*, not the container, so
   normal replica-set discovery makes the driver chase an unreachable primary
   and the connection **times out**. Fix: leave the **Replica set** field
   empty and set the **URL** (it overrides the fields above) to
   ```
   mongodb://127.0.0.1:27017/business-cockpit?directConnection=true
   ```
   `directConnection=true` treats the node as a standalone: no topology
   discovery, no set-name check, everything stays inside the tunnel. Do **not**
   add a `replicaSet=` parameter. If you then get an *auth* error instead of a
   timeout, connectivity is fine -- append `&authSource=admin` as a fallback.
6. `Test Connection` while a run with the DB is active.

Auth uses your existing host SSH keys (the container's `authorized_keys` is
rebuilt from `~/.ssh/*.pub` on every start), so no new credentials. The
`vscode` account is auto-unlocked on start (its shadow password is `!`, which
`sshd`'s `UsePAM no` config would otherwise reject as an invalid user), so
pubkey auth just works.

## Browser access

Port offset for this workspace: **+30000**
(With `0` the host ports match the container ports.)
Inside the container the offset is available as `$HOST_PORTOFFSET`
(e.g. to build host-visible URLs: `http://localhost:$((8080 + HOST_PORTOFFSET))`).

| Host | Container | Service |
|------|-----------|---------|
| 34200 | 4200 | Angular |
| 33000 | 3000 | React |
| 35173 | 5173 | VueJS |
| 38080 | 8080 | business-cockpit |
| 38180 | 8180 | keycloak |
| 38025 | 8025 | mailpit |
| 37017 | 7017 | mongodb |
| 32222 | 2222 | ssh-tunnel |

When parallel story containers run, `spawn-workspace.sh` automatically picks
the next free multiple of 10000 as the offset. The run configs for this
workspace are pre-wired with the offset URLs:
`vanillabp.cockpit.application-uri`, OAuth redirect URIs, and the issuer URI
are passed as JVM system properties, so OAuth callbacks between cockpit and
auth server (see the table above) line up.

## Useful container commands

| Command     | Purpose                                                         |
|-------------|-----------------------------------------------------------------|
| `branches`  | List the current branch of every worktree                       |
| `docker ps` | Running Testcontainers / compose stacks                         |
| `mvn …`     | Works in every repo directly (symlinked into /usr/local/bin)    |
| `claude`    | Claude Code with shared memory across all story containers      |

## Workspace shortcuts

The workspace root `/workspaces/showcase-vuejs` is exposed three ways so you
rarely need to type the absolute path:

| Shortcut                   | Example                                  | What happens                                                                              |
|----------------------------|------------------------------------------|-------------------------------------------------------------------------------------------|
| `$WS`                       | `cat $WS/README.md`                       | Plain env var. Works in scripts too.                                                      |
| `~/ws`                     | `vim ~/ws/./pom.xml`         | Symlink in your home dir, plays nice with Tab-completion.                                 |
| `CDPATH`                   | `cd application` from anywhere           | `cd <name>` first tries the current directory, then `/workspaces/showcase-vuejs/<name>`.       |

Set up in `/etc/profile.d/zz-SC-V-env.sh` and `/etc/bash.bashrc` so every
shell (login, non-login, IDE terminal) picks them up automatically.

## Disposing the workspace

Run on the **host** (not in the container):

```sh
dispose-workspace.sh feature/sonnet-2
```

This removes the worktrees, the workspace directory, and the Docker container.
`--delete-branch` also deletes the local branch in the source repos.
`--force` skips the dirty-check (and discards any uncommitted work).

## Trying it by hand

This section is for the Business Cockpit in `business-cockpit-ui` and `business-cockpit-backend`; both repositories link here.
Run the commands from the workspace root `/workspaces/showcase-vuejs` (the variable `WS` holds it; elsewhere, set `WS` to your checkout) unless a step says another folder.
You need Docker, Java 25, Maven and Node.js 24. Each step tells you in which terminal it runs; the steps 4, 5 and 8 keep a terminal busy, so use one terminal for each.

1. Build the user interface (once, and after every change of it):

   ```sh
   cd $WS/business-cockpit-ui
   npm ci
   npm run build
   ```

2. Build the backend (once, and after every change of it). The property names the built types library of the user interface:

   ```sh
   cd $WS/business-cockpit-backend
   mvn -B install -DskipTests -Dbc-types.local=$WS/business-cockpit-ui/packages/bc-types
   ```

3. Start MongoDB, Mailpit and Keycloak. In a dev container the browser outside reaches a service at its port plus `$HOST_PORTOFFSET` (see "Browser access"); `local-ports.sh` sets the matching ports, so Keycloak also listens at 8180 + offset and the login works from outside. Source it in every terminal of the steps 3, 5 and 8:

   ```sh
   cd $WS/business-cockpit-backend
   . ./local-ports.sh
   docker compose up -d --wait
   ```

4. Start the user interface as the nginx image (the backend passes every path it does not know to port 8081):

   ```sh
   cd $WS/business-cockpit-ui
   docker build -t business-cockpit-ui -f docker/Dockerfile .
   docker run -d --name business-cockpit-ui -p 8081:80 business-cockpit-ui
   ```

5. Start the backend with the profile `local` (this terminal stays busy; the cockpit is ready when the log says `Started CockpitApplication`):

   ```sh
   cd $WS/business-cockpit-backend
   . ./local-ports.sh
   mvn -B spring-boot:run -pl application -Dspring-boot.run.profiles=local
   ```

6. Open http://localhost:8080 and log in. Outside the dev container, open `http://localhost:<8080 + HOST_PORTOFFSET>` instead (38080 with the offset 30000); the services listen on 0.0.0.0, and Keycloak is at `<8180 + offset>`, Mailpit at `<8025 + offset>`. Always use this address, never the one of the nginx image. The password of every user equals its name:

   | User | Groups | What the user sees |
   |---|---|---|
   | `clerk` | `clerks` | the tasks and cases of every module without an access group |
   | `officer` | `LOAN_OFFICERS` | the same, and the button "Request a loan" of the header blueprint |
   | `visitor` | none | nothing |

   Mailpit shows the notification mails at http://localhost:8025. The Keycloak admin console is at http://localhost:8180 (`admin`, `admin`).

7. Fill the cockpit with demo data. The blueprint applications of `vanillabp-blueprints/blueprints` are workflow modules which report to the cockpit. All three register the module `loan-approval`, so run one, look at what it shows, stop it with `Ctrl+C`, and start the next. Clone them once, into the folder the live test uses as well (Git ignores it):

   ```sh
   git clone --depth 1 https://github.com/vanillabp-blueprints/blueprints.git $WS/business-cockpit-ui/e2e/live/blueprints
   ```

   Then start one application (this terminal stays busy). The settings file adds the snapshot repository of Maven Central, which the blueprints need. The arguments move the application to port 8090 and point it at this cockpit:

   ```sh
   APPLICATION=cockpit-user-task-application   # or cockpit-workflow-details-application, or cockpit-header-extension-application
   cd $WS/business-cockpit-ui/e2e/live/blueprints/blueprints-cockpit/$APPLICATION/springboot
   mvn -B -s $WS/business-cockpit-ui/e2e/live/maven-settings.xml spring-boot:run \
     -Dspring-boot.run.arguments="--server.port=8090 --vanillabp.cockpit.rest.base-url=http://localhost:8080 --vanillabp.cockpit.rest.authentication.username=bpms-api --vanillabp.cockpit.rest.authentication.password=local-bpms-api-password --vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=http://localhost:8090/loan-approval --loan-approval.cockpit.base-url=http://localhost:8080"
   ```

   When the log says `Started Application`, start a loan approval in another terminal; the answer is the id of the case. Start a few, with other amounts:

   ```sh
   curl "http://localhost:8090/loan-approval/api/loan-requests/start?amount=5000"
   curl "http://localhost:8090/loan-approval/api/loan-requests/start?amount=7000"
   ```

   - `cockpit-user-task-application`: the lists show the user tasks "Assess risk" and, after you complete it, "Check documents". Open a task, claim it, fill in the form, and complete it.
   - `cockpit-workflow-details-application`: the case list has the columns Applicant and Status, and the page of a case shows its open task, its data and the action "Withdraw loan request".
   - `cockpit-header-extension-application`: log in as `officer`; the header shows "Request a loan". `clerk` does not see the button. The start form starts a case.

   The cockpit keeps what the applications reported, so the lists stay filled after you stop an application.

8. Develop the user interface with hot reload instead of the nginx image: stop the container (`docker rm -f business-cockpit-ui`), start the backend with the profiles `local,ui-dev-server` (after `. ./local-ports.sh`), run `npm run dev` in `business-cockpit-ui` (the dev server listens on 0.0.0.0; its hot reload connects to port 5173 + `$HOST_PORTOFFSET`), and open http://localhost:8080 (outside: 8080 + offset).

9. Publish the npm packages into a local registry (optional; needed only to try them the way a consumer installs them). A Verdaccio runs from the compose file of the UI repository on port 4873 and passes every other package through from npmjs.org. Inside the dev container, 4873 is not published to the host yet. Once the devcontainer publishes it (`-p 34873:4873` in the `runArgs` of `.devcontainer/devcontainer.json`), the registry is at `http://localhost:<4873 + HOST_PORTOFFSET>` (34873 with the offset 30000) from outside. The packages must be built (step 1):

   ```sh
   cd $WS/business-cockpit-ui
   cp -n .npmrc.example .npmrc   # Git ignores .npmrc; the publish script logs in as admin itself
   docker compose up -d
   timeout 120 bash -c 'until curl -sf http://localhost:4873/-/ping >/dev/null; do sleep 3; done'
   npm run publish:npm
   ```

   A project that uses the packages has the same two lines in its own `.npmrc` (`.npmrc.example`). Publishing the same version again fails, because the registry keeps a version for good; bump it with `npm run set-version <version>`, run `npm run unpublish:npm`, or empty the registry with `docker compose down -v`. Nothing goes to npmjs.org.

10. Stop everything. Press `Ctrl+C` in the terminals of the backend and of the application, then:

   ```sh
   docker rm -f business-cockpit-ui
   (cd $WS/business-cockpit-ui && docker compose down -v)
   cd $WS/business-cockpit-backend
   docker compose down
   ```

   To start again with empty data, throw the database and Keycloak away: `docker compose down -v` instead of `docker compose down`, then start with step 3. A clean run of all checks is `sh business-cockpit-ui/plan/checks/S77.sh`; it starts and stops the whole stack itself.

The end-to-end tests have their own commands, see the `README.md` of `business-cockpit-ui`; the overview of what was built is `business-cockpit-ui/HANDOVER.md`.
