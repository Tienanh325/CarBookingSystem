const fs = require("node:fs");
const path = require("node:path");
const webPush = require("web-push");
const dotenv = require("dotenv");
const file = path.resolve(__dirname, "../.env");
const source = fs.readFileSync(file, "utf8");
const config = dotenv.parse(source);
if (config.WEB_PUSH_PUBLIC_KEY || config.WEB_PUSH_PRIVATE_KEY) {
  if (!config.WEB_PUSH_PUBLIC_KEY || !config.WEB_PUSH_PRIVATE_KEY)
    throw Error("Incomplete VAPID configuration. Restore the matching pair.");
  console.log("Existing VAPID keys preserved.");
} else {
  const keys = webPush.generateVAPIDKeys();
  const content = source.replace(/^\s*WEB_PUSH_(PUBLIC|PRIVATE)_KEY\s*=.*$/gm, "");
  fs.writeFileSync(
    file,
    content + "\nWEB_PUSH_PUBLIC_KEY=" + keys.publicKey + "\nWEB_PUSH_PRIVATE_KEY=" + keys.privateKey + "\n"
  );
  console.log("Local VAPID keys created. Restart the API to load them.");
}
