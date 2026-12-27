import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidates = [
  path.resolve(
    __dirname,
    "../ios/profiles/saveit-share-extension-appstore.mobileprovision",
  ),
  path.resolve(
    __dirname,
    "../credentials/saveit-share-extension-appstore.mobileprovision",
  ),
];

if (process.env.EAS_BUILD_PLATFORM !== "ios") {
  process.exit(0);
}

const source = candidates.find((candidate) => existsSync(candidate));

if (!source) {
  console.warn(
    "[eas] Share Extension provisioning profile not found, skipping install",
  );
  process.exit(0);
}

const decoded = execFileSync("security", ["cms", "-D", "-i", source], {
  encoding: "utf8",
});
const uuidMatch = decoded.match(
  /<key>UUID<\/key>\s*<string>([0-9a-fA-F-]{36})<\/string>/,
);

if (!uuidMatch) {
  console.warn("[eas] Share Extension provisioning profile UUID missing");
  process.exit(0);
}

const profileUuid = uuidMatch[1];
const targetDir = path.join(
  os.homedir(),
  "Library/MobileDevice/Provisioning Profiles",
);
const target = path.join(targetDir, `${profileUuid}.mobileprovision`);

mkdirSync(targetDir, { recursive: true });
copyFileSync(source, target);
console.log(
  `[eas] installed Share Extension provisioning profile ${profileUuid}`,
);
