#!/usr/bin/env node

import fs from "fs";
import net from "net";
import { execSync } from "child_process";
import keytar from "keytar";

const CONFIG_PATH = new URL("./config.json", import.meta.url).pathname;
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));

const isReachable = (host, port = 445, timeout = 1000) => {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    }).on("timeout", () => {
      socket.destroy();
      resolve(false);
    }).on("error", () => resolve(false))
      .connect(port, host);
  });
};

const mountShare = async (share) => {
  const password = await keytar.getPassword("netmount-mac", share.username);
  if (!password) {
    console.log(`⚠️ No password in Keychain for ${share.username}. Run: netmount-mac add-password`);
    return;
  }

  const url = `${share.protocol}://${share.username}:${password}@${share.server}/${share.path}`;
  const cmd = `
  osascript -e 'try
    mount volume "${url}"
  end try'`;
  execSync(cmd);
  console.log(`✅ Mounted ${share.name}`);
};

const checkAndMount = async () => {
  for (const share of config.shares) {
    const reachable = await isReachable(share.server);
    if (reachable) {
      mountShare(share);
    } else {
      console.log(`❌ ${share.server} unreachable`);
    }
  }
};

(async () => {
  await checkAndMount();
  setInterval(checkAndMount, config.interval * 1000);
})();
