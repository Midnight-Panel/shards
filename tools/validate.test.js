import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { validateShardData } from './validate.js';

function createShard(overrides = {}) {
  return {
    formatVersion: 'midnight_shard_v1',
    collection: { name: 'Test', author: 'Tests' },
    shard: {
      name: 'Test shard',
      author: 'Tests',
      version: '1.0.0',
      defaultDockerImage: 'example/runtime:1',
      dockerImages: { 'Test runtime': 'example/runtime:1' },
      startupCommand: 'run-server --port {{SERVER_PORT}}',
      installImage: 'example/installer:1',
      installInterpreter: '/bin/sh',
      installScript: 'echo installing',
      variables: [],
      configFiles: []
    },
    ...overrides
  };
}

test('accepts a complete shard with system placeholders', () => {
  const result = validateShardData(createShard());

  assert.deepEqual(result.errors, []);
});

test('rejects non-object JSON roots without throwing', () => {
  const result = validateShardData(null);

  assert.match(result.errors[0], /JSON object/);
});

test('rejects default images that are not offered', () => {
  const pkg = createShard();
  pkg.shard.defaultDockerImage = 'example/other:1';

  const result = validateShardData(pkg);

  assert.ok(result.errors.some(error => error.includes('defaultDockerImage is not present')));
});

test('rejects undefined placeholders in startup, installation, and config mappings', () => {
  const pkg = createShard();
  pkg.shard.startupCommand = 'run-server {{MISSING_STARTUP}}';
  pkg.shard.installScript = 'install {{MISSING_INSTALL}}';
  pkg.shard.configFiles = [{
    path: 'server.properties',
    parser: 'properties',
    mappings: { 'server-port': '{{MISSING_CONFIG}}' }
  }];

  const result = validateShardData(pkg);

  assert.equal(result.errors.filter(error => error.includes('Undefined placeholder')).length, 3);
});

test('rejects duplicate variable names and malformed Docker image mappings', () => {
  const pkg = createShard();
  pkg.shard.dockerImages = { 'Broken runtime': '' };
  pkg.shard.variables = [
    { name: 'First', envVariable: 'APP_PORT' },
    { name: 'Second', envVariable: 'app_port' }
  ];

  const result = validateShardData(pkg);

  assert.ok(result.errors.some(error => error.includes('Invalid Docker image mapping')));
  assert.ok(result.errors.some(error => error.includes('Duplicate variable envVariable')));
});

test('Paper and Velocity installers use the current stable-build API', () => {
  for (const project of ['paper', 'velocity']) {
    const file = new URL(`../minecraft/${project}.json`, import.meta.url);
    const shard = JSON.parse(fs.readFileSync(file, 'utf8')).shard;

    assert.match(shard.installScript, /https:\/\/fill\.papermc\.io\/v3\/projects\//);
    assert.match(shard.installScript, /User-Agent:/);
    assert.match(shard.installScript, /channel == "STABLE"/);
    assert.match(shard.installScript, /\.downloads\["server:default"\]\.url/);
    assert.doesNotMatch(shard.installScript, /api\.papermc\.io\/v2/);
  }
});

test('Java Minecraft servers bind to the container interfaces, not the host IP', () => {
  for (const project of ['paper', 'purpur', 'vanilla', 'fabric', 'neoforge']) {
    const file = new URL(`../minecraft/${project}.json`, import.meta.url);
    const shard = JSON.parse(fs.readFileSync(file, 'utf8')).shard;
    const properties = shard.configFiles.find(config => config.path === 'server.properties');

    assert.equal(properties.mappings['server-ip'], '0.0.0.0', `${project} must bind inside Docker`);
  }
});
