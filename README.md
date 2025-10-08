# NetMount (macOS Network Drive Auto-Mounter)

NetMount is a Node.js script for macOS that automatically mounts network shares (SMB, AFP, NFS, etc.) when reachable. Passwords are stored securely in macOS Keychain using [`keytar`](https://www.npmjs.com/package/keytar).

## Project Structure

- `netmount.js` → Main mounting script
- `set-passwords.js` → 
- `setup.js` → Prompts for and stores Keychain passwords + Adds LaunchAgent for auto-start at login
- `config.json` → Network shares configuration
- `package.json` → Node project info and scripts

## Installation

```bash
git clone https://github.com/yourusername/netmount.git
cd netmount
npm install
```

## Run setup:
```bash
npm start
```


