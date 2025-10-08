#!/usr/bin/env node
import fs from "fs";
import os from "os";
import path from "path";
import readline from "readline";
import { execSync } from "child_process";
import net from "net";
import keytar from "keytar";

// --- Load config ---
const configPath = "./config.json";
if (!fs.existsSync(configPath)) {
  console.error("❌ config.json not found in current directory.");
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
    return;
  }

  // Mount via AppleScript
  const cmd = `osascript -e 'mount volume "${share.protocol}://${share.username}:${password}@${share.server}/${share.path}"'`;
  try {
    execSync(cmd);
    console.log(`✅ Mounted: ${share.name}`);
  } catch (err) {
    console.error(`⚠️ Failed to mount ${share.name}:`, err.message);
  }
}

// --- Set up LaunchAgent ---
function setupLaunchAgent() {
  const nodePath = execSync("which node").toString().trim();
  const plistPath = path.join(os.homedir(), "Library/LaunchAgents/com.netmount.plist");
  const scriptPath = path.join(process.cwd(), "setup.js");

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
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <false/>
  <key>StandardOutPath</key>
  <string>${path.join(os.homedir(), "Library/Logs/netmount.log")}</string>
  <key>StandardErrorPath</key>
  <string>${path.join(os.homedir(), "Library/Logs/netmount.err")}</string>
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
