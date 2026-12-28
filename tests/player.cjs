// node --test tests/player.cjs · no browser or editor credentials required
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {Script} = require('node:vm');
const {playerSource} = require('../player-build');
const owner = readFileSync(__dirname+'/../game.html','utf8');

test('M8 · ทั้งสองหน้าใช้สคริปต์ที่ทำงานได้และโหลดฉากเดียวกัน', () => {
  const player = playerSource(owner);
  for (const html of [owner, player]) {
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length && html.includes("fetch('/layout.json'"));
    for (const [,body] of scripts) new Script(body);
  }
  const assets = html => [...html.matchAll(/<script src="\/?(a-\w+\.js)"/g)].map(m=>m[1]);
  assert.ok(assets(owner).length);
  assert.deepEqual(assets(player),assets(owner));
  assert.ok(!player.includes('<script src="a-'));
  assert.ok(owner.includes('devpw') && !player.includes('devpw'));
  assert.ok(player.includes('data-version="play"') && !owner.includes('data-version="play"'));
});

test('M8 · ไม่ส่งหน้าให้ผู้เล่นเมื่อแบ่งส่วนผิดหรือเหลือทางเข้าตัวแก้ไข', () => {
  for (const bad of ['/*@owner*/', '/*@end-owner*/', '/*@owner*//*@owner*//*@end-owner*/',
      '/*@owner*//*@player let x *//*@end-owner*/', 'ED.open()', 'window.__hudEdit()', 'nee-resume']) {
    assert.throws(() => playerSource(owner + bad));
  }
});
