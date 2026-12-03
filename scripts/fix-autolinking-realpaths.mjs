import { readFileSync, writeFileSync, realpathSync, existsSync } from "node:fs";

const path = new URL("../android/build/generated/autolinking/autolinking.json", import.meta.url);
const file = path.pathname.startsWith("/") && process.platform === "win32" ? path.pathname.slice(1) : path.pathname;
if (!existsSync(file)) {
  console.error("missing", file);
  process.exit(1);
}
const json = JSON.parse(readFileSync(file, "utf8"));

function fix(obj) {
  if (!obj || typeof obj !== "object") return;
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === "string" && /node_modules|[\\/]p[\\/]/.test(value)) {
      try {
        // CMake chokes on Windows backslashes in generated Android-autolinking.cmake
        obj[key] = realpathSync(value).replace(/\\/g, "/");
      } catch {
        /* keep */
      }
    } else if (value && typeof value === "object") {
      fix(value);
    }
  }
}

fix(json);
writeFileSync(file, JSON.stringify(json));
for (const [name, dep] of Object.entries(json.dependencies ?? {})) {
  if (/reanimated|worklets|gesture|screens|safe-area|svg/i.test(name)) {
    console.log(name, dep.root);
  }
}
