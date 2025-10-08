#!/usr/bin/env node
import fs from "fs";
import keytar from "keytar";
import readline from "readline";

// --- Load config ---
const configPath = "./config.json";
if (!fs.existsSync(configPath)) {
  console.error("❌ config.json not found in the current directory.");
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));

// --- Setup readline ---
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function askQuestion(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

async function setPasswords() {
  console.log("\n🔑 Setting passwords for shares in config.json\n");

  for (const share of config.shares) {
    const service = `netmount:${share.name}`;

    // Prompt for password
    const password = await askQuestion(`Enter password for ${share.username}@${share.name} (${share.server}): `);

    // Remove existing entry (if any) to replace
    await keytar.deletePassword(service, share.username);

    // Set new password
    await keytar.setPassword(service, share.username, password);
    console.log(`✅ Password stored for ${share.username}@${share.name}\n`);
  }

  rl.close();
  console.log("🎉 All passwords have been set/updated in macOS Keychain!");
}

setPasswords().catch((err) => {
  console.error("💥 Error:", err);
  rl.close();
});
