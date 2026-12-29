# edtt

```
          _ _   _
  ___  __| | |_| |_
 / _ \/ _` | __| __|
|  __/ (_| | |_| |_
 \___|\__,_|\__|\__|
```

**Editor Tunnel: edit files from your server in the browser.**

[![npx](https://img.shields.io/badge/npx-%40arielpchara%2Fedtt-ff2d55?style=flat-square)](https://www.npmjs.com/package/@arielpchara/edtt)
[![node](https://img.shields.io/badge/node-%3E%3D20-339933?style=flat-square)](https://nodejs.org)
[![license](https://img.shields.io/badge/license-ISC-blue?style=flat-square)](#license)
[![typescript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square)](https://www.typescriptlang.org)

SSH into a box. Fight vim. Save a YAML file. Or serve the file on the box, tunnel from your laptop, and edit it in the browser. No OTP. HTTP on localhost.

```bash
# On the server
npx @arielpchara/edtt serve /etc/nginx/nginx.conf

# On your laptop — leave this running
npx @arielpchara/edtt tunnel user@that-server --port=8080
```

```
$ npx @arielpchara/edtt tunnel user@that-server --port=8080

  🚇 SSH tunnel
      http://localhost:8080  →  user@that-server:3000
     Leave this running. Restart serve on the server without resetting the tunnel.
     The editor opens in your browser when the tunnel is up.
     VS Code: vscode://arielpchara.edtt/open?port=8080
```

The editor opens in your browser when the tunnel is up. Edit. Hit **⌘S** / **Ctrl+S**.

---

## Why

Editing a config on a remote machine should not mean wrestling a shell editor over SSH. edtt starts a localhost editor on the server; from your laptop you open an SSH tunnel and edit in the browser. Aimed at DevOps engineers and anyone who needs to change a file on a box without cloning a repo or installing an IDE.

SSH is the lock. Zero install. Keep `serve` bound to localhost — the tunnel is the recommended way in. OTP is opt-in.

## Quick start

Requires [Node.js](https://nodejs.org) 20 or newer. **Recommended:** tunnel from your laptop so the editor stays on localhost on the server.

```bash
# 1. On the server
npx @arielpchara/edtt serve ./config.yaml

# 2. On your laptop — leave this open (survives serve restarts)
npx @arielpchara/edtt tunnel user@that-server --port=8080
```

The editor opens at `http://localhost:8080` when the tunnel is up.

Same machine (no SSH):

```bash
npx @arielpchara/edtt serve ./config.yaml
# then open http://localhost:3000
```

```bash
# Create the file if it does not exist
npx @arielpchara/edtt serve ./new.yaml --create

# Serve on a non-default port — match it with --remote-port
npx @arielpchara/edtt serve ./app.conf --port 4000
npx @arielpchara/edtt tunnel user@that-server --port=8080 --remote-port 4000
```

### Open in VS Code

With the [VS Code extension](./vscode/README.md) on your laptop you can skip `edtt tunnel`. SSH into the server and run `serve`; it prints a link:

```text
  Open in VS Code
     vscode://arielpchara.edtt/open?target=user@that-server&port=3000
```

Click it, or run **edtt: Open Link…** in VS Code and paste it. The extension opens the SSH tunnel, and the file opens in a normal tab. **⌘S** / **Ctrl+S** saves it on the server.

The link uses the address you connected to. If your laptop reaches the server another way (NAT, jump host, SSH alias), or you ran `serve` with `sudo`, pass it yourself:

```bash
npx @arielpchara/edtt serve ./config.yaml --ssh-target user@that-server
```

The extension is not on the Marketplace yet. Download [`edtt.vsix`](https://github.com/arielpchara/edtt/releases/latest/download/edtt.vsix) from the latest GitHub release, then install it:

```bash
code --install-extension edtt.vsix --force
```

Or build and install it from a clone:

```bash
npm install && npm install --prefix vscode
npm run package:vscode
code --install-extension vscode/edtt-0.1.0.vsix
```

### Docker demo

`serve` binds **127.0.0.1 inside the container**. HTTP is not published — not on `0.0.0.0`, not on the host. The only way in is SSH on `127.0.0.1:2222`, then `edtt tunnel`.

```bash
docker compose up --build
```

On your laptop:

```bash
npx @arielpchara/edtt tunnel demo@127.0.0.1 --port=8080 --ssh-port 2222 -i demo/.ssh/id_ed25519
```

The compose entrypoint writes `demo/.ssh/id_ed25519` on first boot. Open `http://localhost:8080`. Edits land in `./demo` on the host.

## Features

- **Browser editor** — syntax highlighting from the file extension (`yaml`, `json`, `sh`, and more); other files, such as `.conf`, open as plain text
- **Save from the browser** — one click or **⌘S** / **Ctrl+S**; the button stays off until the file is dirty
- **VS Code** — `serve` prints a link that opens the file in VS Code and saves it back over SSH
- **Session history** — restore earlier saves from this run without leaving the page
- **Status bar** — serve state, tunnel, directory, host, and port at the bottom of the editor
- **HTTPS (opt-in)** — `--https` generates a self-signed cert (or bring your own)
- **OTP + JWT (opt-in)** — `--enable-security` prints a 6-digit code; RS256 token in the browser
- **3-strike lockout** — with OTP on, three bad attempts and the process exits
- **SSH tunnel** — `edtt tunnel --port=8080` on your laptop; stays up when you stop and restart `serve`; opens the editor in your browser when the tunnel is up
- **Fail-fast validation** — refuses directories, binary files, and anything over 512 KB
- **Zero install** — `npx @arielpchara/edtt serve <file>` / `npx @arielpchara/edtt tunnel <target>`

## CLI

The npm package is `@arielpchara/edtt`. Installed globally
(`npm install -g @arielpchara/edtt`), the command is `edtt`. Add `--version` to print the installed version or
`--help` to list the commands.

### `serve` — run on the server

```bash
npx @arielpchara/edtt serve <file> [options]
```

| Argument / option | Default | Description |
|---|---|---|
| `<file>` | required | Path to the file to edit |
| `-p, --port <port>` | `3000` | Port the server listens on |
| `-H, --host <host>` | `localhost` | Host the server binds to |
| `--create` | `false` | Create the file if it does not exist |
| `--token-ttl <seconds>` | `300` | JWT lifetime in seconds (with `--enable-security`) |
| `--enable-security` | `false` | Require OTP + JWT |
| `--https` | `false` | Serve over HTTPS |
| `--ssh-target <target>` | detected | SSH target in the VS Code link |
| `--ssh-port <port>` | detected | SSH port in the VS Code link |

If `<file>` is missing, a directory, too large, or binary, edtt prints an error and exits before opening a port.

If the file does not exist and you omit `--create`, you get a confirmation prompt.

### `tunnel` — run on your laptop (recommended)

```bash
npx @arielpchara/edtt tunnel <user@host> [--port 8080]
```

| Argument / option | Default | Description |
|---|---|---|
| `<user@host>` | required | SSH target, or an SSH config `Host` |
| `-p, --port <port>` | `8080` | Local port — open `http://localhost:<port>` |
| `--remote-port <port>` | `3000` | Port `serve` is using on the server |
| `--ssh-port <port>` | `22` | SSH port on the target host |
| `-i, --identity <file>` | — | SSH private key |
| `--https` | `false` | Remote serve uses HTTPS |

Opens `ssh -N -L` and stays up until you hit Ctrl+C. When the tunnel can reach `serve`, the editor opens in your default browser. If SSH drops, it logs a warning and retries every 1 second. Stopping `serve` does not close the tunnel — start another file and reuse it.

Needs `ssh` on your PATH. Auth uses your existing SSH config and keys.

## Security

OTP is **off by default**. Access is SSH: keep `serve` on localhost and `tunnel` from your laptop. Pass `--enable-security` if you bind `serve` without a tunnel.

With `--enable-security`:

1. An **RSA-2048** key pair is generated in memory. Restarting the server invalidates every JWT.
2. A **6-digit OTP** is generated with `crypto.randomInt`.
3. The OTP works **once** for this process.
4. Tokens are **RS256**, expiring after `--token-ttl` seconds.
5. After **3 failed OTP attempts** the process exits. Binding off loopback prints a warning — that exit is a denial-of-service vector.

TLS is separate from auth. HTTP is the default. Pass `--https` (or set `USE_TLS=true`) for TLS.

## Configuration

Environment variables are optional. CLI flags win when both are set.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Listen port |
| `HOST` | `localhost` | Bind address |
| `USE_TLS` | `false` | Set `true` for HTTPS |
| `CERT_PATH` | — | TLS cert (PEM). Unset → self-signed |
| `KEY_PATH` | — | TLS private key (PEM) |

## HTTP API

Auth is a `Authorization: Bearer <jwt>` header when `--enable-security` is on.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `GET` | `/health` | no | `{ "status": "ok", "securityEnabled": false }` |
| `POST` | `/auth/exchange-token` | OTP body | `{ "otp": "482910" }` → JWT. Missing when security is off. 3 failures → process exit |
| `GET` | `/status` | JWT | Serve host, port, directory, TLS, security |
| `GET` | `/file-meta` | JWT | Filename, path, size, modification time, type |
| `GET` | `/file` | JWT | Raw file content |
| `PUT` | `/file` | JWT | `{ "content": "…" }` → `204` |

## Development

```bash
npm install
npm run dev            # HTTP server with live reload
npm test               # backend unit tests (Jest)
npm run test:web       # UI tests (Vitest)
npm run test:vscode    # VS Code extension tests (Jest)
npm run package:vscode # build the extension .vsix
npm run build:all      # CLI + web production build
npm run typecheck      # TypeScript
npm run format         # Prettier
```

The landing page in `docs/` is published to <https://arielpchara.github.io/edtt/> by
[the Pages workflow](./.github/workflows/pages.yml) when a change to it reaches `main`.

Hexagonal architecture (ports and adapters). Conventions live in [AGENTS.md](./AGENTS.md).

```
src/
├── core/          # ports + pure domain (files, security, logging, tunnel, browser, vscode)
├── adapters/      # cli, http, files, security, logger, tunnel, browser
├── config/        # AppConfig
└── bin.ts         # composition root
web/               # React + Vite editor (built to dist/web/)
vscode/            # VS Code extension
docs/              # Static landing page, published to GitHub Pages
rest/              # REST Client .http scenarios
```


## Contributing

PRs are welcome. Read [AGENTS.md](./AGENTS.md) before you touch code — layout, dependency rules, and test conventions are strict on purpose.

## Built with AI

This project was built with AI assistance. Treat the code like any other open-source dependency — review it before you rely on it.

The rebuild story lives in [REVIEW.md](./REVIEW.md).

## License

ISC
