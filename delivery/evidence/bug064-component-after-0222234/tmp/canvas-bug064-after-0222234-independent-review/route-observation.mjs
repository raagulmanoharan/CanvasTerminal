import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
const originalWrite = fs.writeFileSync;
fs.writeFileSync = function (path, ...args) {
  if (path === '/tmp/canvas-bug061-native-20b45a7-independent-review/unregistered-notification-observation.json') {
    return originalWrite('/tmp/canvas-bug064-after-0222234-independent-review/unregistered-notification-observation.json', ...args);
  }
  return originalWrite(path, ...args);
};
syncBuiltinESMExports();
