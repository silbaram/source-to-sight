'use strict';
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const testsDir = __dirname;
const repoRoot = path.resolve(testsDir, '..');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const keepDir = process.argv[2] ? path.resolve(process.argv[2]) : null;
const workspace = keepDir || fs.mkdtempSync(path.join(os.tmpdir(), 's2s-browser-qa-'));
const storyDir = path.join(workspace, 'story-demo');
const opsDir = path.join(workspace, 'operations-demo');

function run(command, args) {
  console.log('\n>', command, args.join(' '));
  execFileSync(command, args, {cwd: repoRoot, stdio: 'inherit'});
}

try {
  run(python, ['-E', '-S', '-B', 'tests/render_story_demo.py', '--output', storyDir]);
  for (const script of [
    'tests/check_feature_overview_browser.cjs',
    'tests/check_entry_navigation_browser.cjs',
    'tests/check_atlas_entry_browser.cjs',
    'tests/check_learning_journey_browser.cjs',
    'tests/check_story_browser.cjs',
    'tests/check_source_visibility_browser.cjs',
  ]) {
    run(process.execPath, [script, storyDir]);
  }
  run(python, ['-E', '-S', '-B', 'tests/render_operations_demo.py', '--output', opsDir]);
  for (const script of [
    'tests/check_node_operations_browser.cjs',
    'tests/check_arrows_browser.cjs',
  ]) {
    run(process.execPath, [script, opsDir]);
  }
  console.log('\nAll 8 Playwright browser QA suites passed.');
} finally {
  if (!keepDir) {
    fs.rmSync(workspace, {recursive: true, force: true});
  } else {
    console.log('QA fixtures and screenshots kept at:', workspace);
  }
}
