#!/usr/bin/env node
import fs from "fs";
import os from "os";
import path from "path";
import { execSync } from "child_process";

const homeDir = os.homedir();
const agentDir = path.join(homeDir, "Library/LaunchAgents");
const plistPath = path.join(agentDir, "com.netmount.plist");
const nodePath = execSync("which node").toString().trim();
const scriptPath = path.resolve("./netmount.js");

// Step 1: Create LaunchAgent plist
const plist = `<?xml version="1.0" encoding="UTF-8"?>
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
  <string>${homeDir}/Library/Logs/netmount.log</string>
  <key>StandardErrorPath</key>
  <string>${homeDir}/Library/Logs/netmount.err</string>
</dict>
</plist>`;

// Ensure folder exists
if (!fs.existsSync(agentDir)) fs.mkdirSync(agentDir, { recursive: true });

// Write plist
fs.writeFileSync(plistPath, plist);
console.log(`✅ Created LaunchAgent at ${plistPath}`);

// Step 2: Load LaunchAgent
try {
  execSync(`launchctl unload ${plistPath} || true`);
  execSync(`launchctl load ${plistPath}`);
  console.log("🚀 LaunchAgent loaded and will run on login");
} catch (err) {
  console.error("⚠️ Failed to load LaunchAgent:", err.message);
}

// Step 3: Run once immediately
try {
  console.log("▶️ Running netmount.js immediately...");
  execSync(`${nodePath} ${scriptPath}`, { stdio: "inherit" });
} catch (err) {
  console.error("⚠️ Failed to run netmount.js:", err.message);
}

console.log("✅ Setup complete!");
