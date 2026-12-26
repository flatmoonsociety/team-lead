import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const setup = fileURLToPath(new URL('../setup.mjs', import.meta.url));
const all = ['--targets', 'codex,claude,gemini'];
const policy = '.agents/team-lead/config.json';
const charter = '.agents/skills/team-charter/SKILL.md';
const lead = '.codex/skills/team-lead/SKILL.md';
const payloads = [
  charter, '.agents/skills/team-charter/references/team-lead.md',
  lead, '.codex/skills/brief/SKILL.md',
  ...['.claude', '.gemini/config'].flatMap(root =>
    ['brief', 'team-lead', 'team-charter'].map(name => `${root}/skills/${name}/SKILL.md`)),
  ...['builder', 'playtester', 'copywriter'].map(role => `.claude/agents/team-${role}.md`),
];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'team-lead-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'test home');
  mkdirSync(home);
  const read = path => readFileSync(join(home, path), 'utf8');
  const write = (path, data) => {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), data);
  };
  function invoke(success, command, ...args) {
    const { status, stdout, stderr, error } = spawnSync(
      process.execPath, [setup, command, '--home', home, ...args],
      { cwd: root, encoding: 'utf8', env: { ...process.env, HOME: root, USERPROFILE: root } },
    );
    assert.ifError(error);
    assert.ok(success ? status === 0 : status > 0,
      `${command} ${args.join(' ')} exited ${status}\n${stdout}\n${stderr}`);
  }
  return {
    home, read, write, exists: path => existsSync(join(home, path)),
    run: (...args) => invoke(true, ...args), reject: (...args) => invoke(false, ...args),
  };
}

test('dry run leaves the home untouched and default install targets only Codex', t => {
  const { run, home, exists } = fixture(t);
  run('install', ...all, '--dry-run');
  assert.deepEqual(readdirSync(home), []);
  run('install');
  assert.ok(exists(lead) && exists(charter));
  assert.ok(!exists('.claude') && !exists('.gemini'));
  run('doctor');
});

test('all adapters install together, preserve user files on repeat and uninstall cleanly', t => {
  const { run, read, write, exists } = fixture(t);
  const unrelated = '.claude/agents/personal.md';
  write(unrelated, 'keep');
  run('install', ...all);
  const installed = payloads.map(read);
  assert.ok(installed.every(text => text.trim().length > 0));
  const custom = '\n' + read(policy);
  JSON.parse(custom);
  write(policy, custom);
  run('install', ...all);
  run('doctor', ...all);
  assert.deepEqual(payloads.map(read), installed);
  assert.equal(read(policy), custom);
  assert.equal(read(unrelated), 'keep');
  run('uninstall');
  for (const path of payloads) assert.ok(!exists(path), path);
  assert.equal(read(policy), custom);
  assert.equal(read(unrelated), 'keep');
});

test('a conflict prevents partial installation and replacement retains the original across reruns', t => {
  const { run, reject, read, write, home, exists } = fixture(t);
  const path = '.gemini/config/skills/team-lead/SKILL.md';
  const original = 'Local version\r\n';
  write(path, original);
  const before = readdirSync(home, { recursive: true });
  reject('install', ...all);
  assert.deepEqual(readdirSync(home, { recursive: true }), before);
  assert.equal(read(path), original);
  run('install', ...all, '--replace');
  assert.notEqual(read(path), original);
  run('install', ...all);
  run('uninstall');
  assert.equal(read(path), original);
  assert.ok(!exists(lead) && !exists(charter));
});

test('configuration survives adding adapters and rejects invalid edits', t => {
  const { run, reject, read, exists } = fixture(t);
  run('install');
  const args = ['--profile', 'lean', '--max-parallel', '1', '--lead', 'local-model',
    '--review', 'require-cross-family'];
  run('configure', ...args);
  const settings = read(policy);
  assert.deepEqual(JSON.parse(settings), {
    profile: 'lean', maxParallel: 1, preferredLead: 'local-model', review: 'require-cross-family',
    models: JSON.parse(readFileSync(new URL('../skills/team-charter/defaults.json', import.meta.url))).models,
  });
  reject('configure', '--profile', 'mistyped');
  reject('configure', '--max-parallel', '0');
  reject('install', '--targets', 'other');
  run('install', '--targets', 'claude');
  run('doctor', '--targets', 'codex,claude');
  assert.equal(read(policy), settings);
  assert.ok(exists(lead));
  assert.ok(!exists('.gemini'));
});

test('standalone calls are opt-in, validate profile names and survive updates', t => {
  const { run, reject, read, exists } = fixture(t);
  run('install', '--targets', 'codex,claude');
  const config = () => JSON.parse(read(policy));
  assert.ok(!config().direct);
  for (const script of ['catalog', 'direct', 'team']) {
    assert.ok(exists('.agents/skills/team-charter/scripts/' + script + '.mjs'));
  }
  assert.ok(exists('.agents/skills/team-charter/references/standalone.md'));
  reject('configure', '--direct', 'yes');
  reject('configure', '--direct', 'on', '--claude-profile', 'claude_../other');
  reject('configure', '--codex-profile', 'claude');
  assert.ok(!config().direct);
  run('configure', '--direct', 'on', '--claude-profile', 'claude_work', '--codex-profile', 'codex-dev');
  run('install');
  assert.equal(config().direct, true);
  assert.equal(config().claudeProfile, 'claude_work');
  assert.equal(config().codexProfile, 'codex-dev');
  run('configure', '--direct', 'off', '--claude-profile', 'default', '--codex-profile', 'default');
  assert.equal(config().direct, false);
  assert.equal(config().claudeProfile, undefined);
  assert.equal(config().codexProfile, undefined);
});

test('named profiles share one policy and stay inside their own directories', t => {
  const { run, reject, read, exists } = fixture(t);
  reject('install', '--targets', 'claude_../../outside');
  run('install', '--targets', 'claude_work,codex-local');
  run('doctor', '--targets', 'claude_work');
  assert.ok(!exists('.claude') && !exists('.codex'));
  assert.ok(exists('.claude_work/agents/team-playtester.md'));
  run('install', ...all);
  assert.equal(read('.codex-local/skills/team-lead/SKILL.md'), read(lead));
  run('uninstall');
  assert.ok(!exists('.claude_work/agents/team-playtester.md'));
});

test('repairs missing files and resumes an interrupted replacement without losing originals', t => {
  const { run, reject, read, write, home } = fixture(t);
  write(lead, 'original');
  run('install', '--replace');
  const expected = read(lead);
  rmSync(join(home, charter));
  reject('configure', '--direct', 'on');
  assert.ok(!JSON.parse(read(policy)).direct);
  write(lead, 'original');
  reject('doctor');
  run('install', '--replace');
  run('doctor');
  assert.equal(read(lead), expected);
  rmSync(join(home, lead));
  run('uninstall');
  assert.equal(read(lead), 'original');
});

test('an interrupted update accepts the recorded previous version only until recovery', t => {
  const { run, reject, read, write } = fixture(t);
  run('install');
  const path = '.agents/team-lead/install.json';
  const record = JSON.parse(read(path));
  const previous = read(charter);
  record.pending = { [lead]: record.files[charter].hash };
  write(path, JSON.stringify(record));
  write(lead, previous + 'edited');
  reject('install', '--replace');
  write(lead, previous);
  reject('doctor');
  run('install');
  run('doctor');
  assert.equal(JSON.parse(read(path)).pending, undefined);
  write(lead, previous);
  reject('install');
});

test('updating an older file list adds new payloads and preserves pre-existing files', t => {
  const { run, reject, read, write } = fixture(t);
  run('install');
  const path = '.agents/team-lead/install.json';
  const record = JSON.parse(read(path));
  delete record.files[lead];
  write(path, JSON.stringify(record));
  write(lead, 'local');
  reject('doctor');
  reject('install');
  run('install', '--replace');
  run('doctor');
  run('uninstall');
  assert.equal(read(lead), 'local');
});

test('doctor detects drift and uninstall protects edits before removing any payloads', t => {
  const { run, reject, read, write } = fixture(t);
  run('install', ...all);
  const path = '.claude/agents/team-playtester.md';
  const original = read(path);
  write(path, original + '\nLocal change\n');
  const changed = payloads.map(read);
  reject('doctor', ...all);
  reject('uninstall');
  assert.deepEqual(payloads.map(read), changed);
  write(path, original);
  run('uninstall');
});
