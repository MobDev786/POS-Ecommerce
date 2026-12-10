// Jest has no native side: tests run against the staging env file's values.
const fs = require('fs');
const path = require('path');

const config = {};
for (const line of fs.readFileSync(path.join(__dirname, '..', '.env.staging'), 'utf8').split(/\r?\n/)) {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/);
  if (match) {
    config[match[1]] = match[2];
  }
}

module.exports = { __esModule: true, default: config, Config: config };
