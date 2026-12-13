# Midnight Panel Container Images (GHCR)

Official container images and runtimes for [Midnight Panel](https://github.com/Midnight-Panel/panel) and Shards, hosted on GitHub Container Registry under **`ghcr.io/midnight-panel/...`**.

Runtime images use a dedicated `container` user (UID 1000) and the Midnight entrypoint script.
Most runtime images support `linux/amd64` and `linux/arm64`; game runtimes and the Debian
SteamCMD installer are `linux/amd64` only. Installer images run as root so installation
scripts can install packages and prepare server files.

---

## 📦 Available Images

### ☕ Java Runtimes (`ghcr.io/midnight-panel/java`)
- `ghcr.io/midnight-panel/java:21` (Latest / Default for modern Minecraft Paper, Purpur, Velocity)
- `ghcr.io/midnight-panel/java:17` (Minecraft 1.18 - 1.20, Lavalink v4)
- `ghcr.io/midnight-panel/java:11`
- `ghcr.io/midnight-panel/java:8` (Minecraft 1.8 - 1.12 legacy)

### 🟩 Node.js Runtimes (`ghcr.io/midnight-panel/nodejs`)
- `ghcr.io/midnight-panel/nodejs:22` (Current)
- `ghcr.io/midnight-panel/nodejs:20` (LTS / Default)
- `ghcr.io/midnight-panel/nodejs:18` (Maintenance)
*Includes `pnpm`, `yarn`, `npm`, `ffmpeg`, and `python3`/`build-essential` for compiling native npm addons.*

### 🐍 Python Runtimes (`ghcr.io/midnight-panel/python`)
- `ghcr.io/midnight-panel/python:3.12` (Latest / Default)
- `ghcr.io/midnight-panel/python:3.11`
- `ghcr.io/midnight-panel/python:3.10`
*Includes `pip`, `wheel`, `setuptools`, `build-essential`, and `ffmpeg`.*

### 🟪 .NET Runtimes (`ghcr.io/midnight-panel/dotnet`)
- `ghcr.io/midnight-panel/dotnet:8` (TShock / Terraria and other .NET 8 servers)

### 🐹 Golang Runtimes (`ghcr.io/midnight-panel/golang`)
- `ghcr.io/midnight-panel/golang:1.23` (Latest / Default)
- `ghcr.io/midnight-panel/golang:1.22`

### 🎮 Game Server Runtimes (`ghcr.io/midnight-panel/games`)
- `ghcr.io/midnight-panel/games:source` (Source 1 & 2 engines, CS2, TF2, Valheim, Palworld, 32-bit & 64-bit SteamCMD compatibility)
- `ghcr.io/midnight-panel/games:rust` (Rust dedicated server runtime)
- `ghcr.io/midnight-panel/games:bedrock` (Minecraft Bedrock dedicated server runtime)

### ⚙️ Installers (`ghcr.io/midnight-panel/installers`)
- `ghcr.io/midnight-panel/installers:alpine` (Fast lightweight installer with `curl`, `jq`, `git`, `tar`, `unzip`, `openjdk21`)
- `ghcr.io/midnight-panel/installers:debian` (SteamCMD, multiarch 32-bit installer)

### 🐧 Base Runtimes (`ghcr.io/midnight-panel/base`)
- `ghcr.io/midnight-panel/base:debian`
- `ghcr.io/midnight-panel/base:alpine`

---

## 🚀 Building & Publishing

Images are automatically built and published to GHCR via GitHub Actions on every push to the `main` branch:

Workflow: [`.github/workflows/build-containers.yml`](../.github/workflows/build-containers.yml)

To trigger manually:
Go to GitHub ➔ **Actions** ➔ **Build and Publish Containers** ➔ **Run workflow**.

---

## 🔓 Publishing: images must be public

The `Build and Publish Containers` workflow pushes every image to `ghcr.io/midnight-panel/...`. GitHub creates new
container packages as **private**, and nodes pull without credentials – a private image fails on install with
`error from registry: unauthorized`.

After an image is published for the first time, make it public once:
**github.com/orgs/Midnight-Panel/packages → the package → Package settings → Danger Zone → Change visibility → Public**.

Check from any machine (no login needed) that a node can pull it:

```bash
docker pull ghcr.io/midnight-panel/installers:alpine
```
