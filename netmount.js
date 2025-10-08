#!/usr/bin/env node
import fs from "fs";
import net from "net";
import { execSync } from "child_process";
import keytar from "keytar";
import readline from "readline";
import { fileURLToPath } from "url";
import path from "path";

// --- Resolve paths safely ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const configPath = path.join(__dirname, "config.json");

// --- Load config ---
if (!fs.existsSync(configPath)) {
  console.error(`❌ config.json not found at ${configPath}`);
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));

// --- Readline for prompting passwords ---
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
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

  // If already mounted, skip
  if (fs.existsSync(mountPath)) {
    console.log(`ℹ️ Already mounted: ${share.name}`);
    return true;
  }

  // Check for password in Keychain
  let password = await keytar.getPassword(service, share.username);

  // Prompt for password if missing or empty
  if (!password) {
    password = await askQuestion(`Enter password for ${share.username}@${share.name} (${share.server}): `);
    await keytar.deletePassword(service, share.username);
    await keytar.setPassword(service, share.username, password);
    console.log(`✅ Password stored for ${share.username}@${share.name}`);
  }

  // Check if host is reachable
  const reachable = await isServerReachable(share.server);
  if (!reachable) {
    console.log(`❌ Server ${share.server} (${share.name}) not reachable`);
    return false;
  }

  // Mount the share via AppleScript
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

// --- Main check loop ---
async function checkAllShares() {
  let allMounted = true;
  for (const share of config.shares) {
    const mounted = await mountShare(share);
    if (!mounted) allMounted = false;
  }
  return allMounted;
}

// --- Main function ---
async function main() {
  console.log(`🚀 NetMount started (interval: ${config.interval}s)`);

  // Initial check
  let allMounted = await checkAllShares();

  // Keep checking until all are mounted
  const intervalId = setInterval(async () => {
    if (allMounted) {
      console.log("✅ All shares mounted. Stopping checks.");
      clearInterval(intervalId);
      rl.close();
      return;
    }

    console.log("🔄 Rechecking shares...");
    allMounted = await checkAllShares();
  }, config.interval * 1000);
}

// --- Run ---
main()
  .catch((err) => {
    console.error("💥 Unexpected error:", err);
    rl.close();
  })
  .finally(() => rl.on("close", () => process.exit(0)));
