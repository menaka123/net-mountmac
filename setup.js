#!/usr/bin/env node
import fs from "fs";
import os from "os";
import path from "path";
import readline from "readline";
import { execSync } from "child_process";
import net from "net";
import keytar from "keytar";
import { fileURLToPath } from "url";

// --- Resolve absolute paths ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.join(__dirname, "config.json");
const logDir = path.join(__dirname, "Logs");

// Ensure Logs folder exists
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, "netmount.log");
const errFile = path.join(logDir, "netmount.err");

// --- Load config ---
if (!fs.existsSync(configPath)) {
  console.error(`❌ config.json not found at ${configPath}`);
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));

// --- Readline for prompting passwords ---
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
function askQuestion(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

// --- Check if host is reachable ---
async function isServerReachable(host, port = 445) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: 3000 }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => resolve(false));
  });
}

// --- Mount a share ---
async function mountShare(share) {
  const service = `netmount:${share.name}`;
  const mountPath = `/Volumes/${share.path}`;

  // Skip if already mounted
  if (fs.existsSync(mountPath)) {
    console.log(`ℹ️ Already mounted: ${share.name}`);
    return true;
  }

  // Get password from Keychain
  let password = await keytar.getPassword(service, share.username);

  // Prompt if missing
  if (!password) {
    password = await askQuestion(`Enter password for ${share.username}@${share.name} (${share.server}): `);
    await keytar.deletePassword(service, share.username);
    await keytar.setPassword(service, share.username, password);
    console.log(`✅ Password stored for ${share.username}@${share.name}`);
  }

  // Check reachability
  const reachable = await isServerReachable(share.server);
  if (!reachable) {
    console.log(`❌ Server ${share.server} (${share.name}) not reachable`);
    return false;
  }

  // Mount via AppleScript
  const cmd = `osascript -e 'mount volume "${share.protocol}://${share.username}:${password}@${share.server}/${share.path}"'`;
  try {
    execSync(cmd);
    console.log(`✅ Mounted: ${share.name}`);
    return true;
  } catch (err) {
    console.error(`⚠️ Failed to mount ${share.name}:`, err.message);
    return false;
  }
}

// --- Setup LaunchAgent ---
function setupLaunchAgent() {
  // Absolute path to Node (use nvm path or fallback to `which node`)
  let nodePath;
  try {
    nodePath = execSync("which node").toString().trim();
  } catch {
    nodePath = "/usr/local/bin/node"; // fallback
  }

  const plistPath = path.join(os.homedir(), "Library/LaunchAgents/com.netmount.plist");
  const scriptPath = path.join(__dirname, "netmount.js"); // main script

  const plistContent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.netmount</string>
  <key>ProgramArguments</key>
  <array>
    <string>${nodePath}</string>
    <string>${scriptPath}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${__dirname}</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${logFile}</string>
  <key>StandardErrorPath</key>
  <string>${errFile}</string>
</dict>
</plist>`;

  fs.writeFileSync(plistPath, plistContent, "utf-8");
  console.log(`✅ LaunchAgent created at ${plistPath}`);
  console.log(`Run this to load it: launchctl load ${plistPath}`);
}

// --- Main ---
async function main() {
  console.log("🚀 NetMount Setup Starting...\n");

  for (const share of config.shares) {
    await mountShare(share);
  }

  rl.close();

  setupLaunchAgent();

  console.log("\n🎉 Setup complete! Shares mounted and LaunchAgent created.");
}

main().catch((err) => {
  console.error("💥 Error:", err);
  rl.close();
});
