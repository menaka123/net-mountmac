import fs from "fs";
import net from "net";
import { execSync } from "child_process";
import keytar from "keytar";

const config = JSON.parse(fs.readFileSync("./config.json", "utf-8"));

/**
 * Check if a host is reachable on SMB (port 445)
 */
async function isServerReachable(host) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: 445, timeout: 3000 }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
    socket.on("timeout", () => resolve(false));
  });
}

/**
 * Mount a single share
 */
async function mountShare(share) {
  console.log(`\n🔍 Checking share: ${share.name} (${share.server})`);

  const reachable = await isServerReachable(share.server);
  if (!reachable) {
    console.log(`❌ Server ${share.server} not reachable.`);
    return;
  }

  // Fetch password from Keychain
  const keytarService = `netmount:${share.name}`;
  const password = await keytar.getPassword(keytarService, share.username);
  if (!password) {
    console.log(`⚠️ No password stored in Keychain for ${share.username}@${share.server}.`);
    console.log(`   Use: await keytar.setPassword("${keytarService}", "${share.username}", "yourpassword")`);
    return;
  }

  // Construct mount command
  const mountCmd = `osascript -e 'mount volume "${share.protocol}://${share.username}:${password}@${share.server}/${share.path}"'`;
  try {
    execSync(mountCmd);
    console.log(`✅ Mounted: ${share.name}`);
  } catch (err) {
    console.error(`⚠️ Failed to mount ${share.name}:`, err.message);
  }
}

/**
 * Main loop
 */
async function main() {
  console.log(`\n🚀 NetMount started (interval: ${config.interval}s)`);
  await checkAllShares();

  setInterval(async () => {
    await checkAllShares();
  }, config.interval * 1000);
}

async function checkAllShares() {
  for (const share of config.shares) {
    await mountShare(share);
  }
}

main().catch((err) => console.error("💥 Unexpected error:", err));
