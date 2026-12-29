# edtt (Editor Tunnel) for VS Code

Open a file from your server in a normal VS Code tab. Saving writes it back to the server through an SSH tunnel.

1. SSH into the server and run `npx @arielpchara/edtt serve ./config.yaml`.
2. Click the `vscode://` link it prints, or run **edtt: Open Link…** and paste it.
3. Edit and save as usual.

Keep `serve` running while you edit. If the tunnel drops, the next save opens it again.

## Install

Download [`edtt.vsix`](https://github.com/arielpchara/edtt/releases/latest/download/edtt.vsix) from the latest GitHub release, then install it:

```bash
code --install-extension edtt.vsix --force
```

## How it connects

- The extension runs `ssh` from your PATH with your own SSH config and keys.
- It asks before it connects to a server for the first time.
- If SSH needs a password or passphrase, choose **Log In From Terminal** and keep that terminal open.
- If `serve` runs with `--enable-security`, VS Code asks for the one-time password.

## Limits

- One link opens one file: the file `serve` was started with.
- UTF-8 text only, up to 512 KB.
- If the file changed on the server since you opened it, VS Code asks before overwriting it.
- With `--enable-security`, saving stops working when the token expires. Restart `serve` with a longer `--token-ttl` to get a new password.
