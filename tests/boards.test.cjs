// Run with node --test tests/boards.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../site/app.js'), 'utf8');

function board(date) {
  return { meta: { date }, secret: 'tea', ranks: ['tea', 'coffee'], tail: [],
    coords: { coffee: [0, 0] }, answer_coords: [1, 1], axes: [] };
}

function setup() {
  const storage = new Map();
  const el = { value: '', style: {}, classList: { add() {} } };
  const giveUp = { id: 'modal-giveup', classList: new Set() };
  giveUp.classList.remove = giveUp.classList.delete;
  const context = vm.createContext({
    document: { readyState: 'loading', addEventListener() {},
      getElementById: id => id === giveUp.id ? giveUp : el },
    location: { search: '' }, URLSearchParams,
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    board, el,
  });
  const run = s => vm.runInContext(s, context);
  run(source);
  run(`
    let now = '2026-12-25';
    todayLocal = () => now;
    render = toast = () => {};
    loadPuzzle = async date => board(date);
    loadIndex = async () => ({ puzzles: ['2026-12-24', now, '2026-12-26'] });
  `);
  return { run, storage, el, giveUp };
}

test('practice ignores future saves and always chooses a released puzzle', async () => {
  const { run } = setup();
  run("store.set('contexo:practice', {date:'2026-12-26', guesses:[]})");
  await run('loadPractice()');
  assert.equal(run('puzzleDate'), '2026-12-24');
  await assert.rejects(run("loadDaily('2026-12-26')"), /not available/);
  await assert.rejects(run("loadArchive('2026-02-31')"), /not available/);
  assert.equal(run('mode'), 'practice');
});

test('slow archive response cannot replace practice or overwrite its progress', async () => {
  const { run, storage } = setup();
  await run('loadDaily(now)');
  const old = run(`let release;
    loadPuzzle = d => d === '2026-12-22' ? new Promise(r => release = r) : Promise.resolve(board(d));
    loadArchive('2026-12-22')`);
  run("state.guesses.push({w:'coffee',rank:2}); saveState()");
  await run('loadPractice(true)');
  run("release(board('2026-12-22'))");
  assert.equal(await old, false);
  assert.equal(run('mode'), 'practice');
  assert.equal(run('puzzleDate'), '2026-12-24');
  assert.equal(JSON.parse(storage.get('contexo:daily:2026-12-25')).guesses.length, 1);
  assert.equal(storage.has('contexo:daily:2026-12-22'), false);
});

test('failed or mismatched loads leave the last good game intact', async () => {
  const { run } = setup();
  await run('loadDaily(now)');
  run("loadPuzzle = async () => board('2026-12-21')");
  await assert.rejects(run('loadPractice(true)'), /incomplete/);
  run("loadPuzzle = async () => { throw Error('offline') }");
  await assert.rejects(run("loadArchive('2026-12-22')"), /offline/);
  assert.equal(run('stateKey()'), 'contexo:daily:2026-12-25');
  assert.equal(run('puzzle.meta.date'), '2026-12-25');
});

test('midnight does not grant a streak for yesterday or penalize a late give-up', async () => {
  const { run, el } = setup();
  await run('loadDaily(now)');
  assert.ok(run('isRealDaily()'));
  run("now = '2026-12-26'; openGiveUp()");
  assert.match(el.textContent, /safe/);
  run('doGiveUp()');
  assert.equal(run('getStats().played'), 0);
  assert.equal(run('getStreak().current'), 0);
});

test('a pending Practice confirmation cannot forfeit a newly arrived Daily', async () => {
  const { run, giveUp, storage, el } = setup();
  await run('loadPractice(true)');
  const loading = run(`let release;
    loadPuzzle = date => new Promise(resolve => release = () => resolve(board(date)));
    loadDaily(now)`);
  run('openGiveUp()');
  assert.match(el.textContent, /safe/);
  assert.ok(giveUp.classList.has('open'));
  run('release()');
  assert.ok(await loading);
  assert.equal(giveUp.classList.has('open'), false);
  run('doGiveUp()'); // Even a queued click must not affect another game.
  assert.equal(run('state.gaveUp'), false);
  assert.equal(run('getStats().played'), 0);
  assert.equal(storage.has('contexo:daily:2026-12-25'), false);
  run('openGiveUp(); doGiveUp(); doGiveUp()');
  assert.equal(run('state.gaveUp'), true);
  assert.equal(run('getStats().played'), 1);
});

test('failed navigation keeps a confirmation valid and dismissal cancels it', async () => {
  const { run, giveUp } = setup();
  await run('loadDaily(now)');
  run("openGiveUp(); loadPuzzle = async () => { throw Error('offline') }");
  await assert.rejects(run('loadPractice(true)'), /offline/);
  assert.ok(giveUp.classList.has('open'));
  run("closeModal($('modal-giveup')); doGiveUp()");
  assert.equal(run('state.gaveUp'), false);
  assert.equal(run('getStats().played'), 0);
});

test('daily outage falls back to Practice without marking today played', async () => {
  const { run } = setup();
  run("loadPuzzle = async d => { if (d === now) throw Error('404'); return board(d) }");
  await run('loadGame()');
  assert.equal(run('mode'), 'practice');
  assert.equal(run('getStats().played'), 0);
});

test('new practice avoids the previous puzzle and resume keeps the latest progress', async () => {
  const { run } = setup();
  await run('loadPractice()');
  run("state.guesses.push({w:'coffee',rank:2}); saveState()");
  await run('loadDaily(now)');
  await run('loadPractice()');
  assert.equal(run('state.guesses.length'), 1);
  run("loadIndex = async () => ({ puzzles: ['2026-12-23', '2026-12-24'] })");
  await run('loadPractice(true)');
  assert.equal(run('puzzleDate'), '2026-12-23');
  assert.equal(run('state.guesses.length'), 0);
});
