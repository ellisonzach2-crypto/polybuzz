// Makes the whole list of photos in the background and gets out of the way when a game needs the graphics card.
// Usage: node tools/photos/run-photos.js MANIFEST OUTDIR   (start it again any time, finished photos are kept)
const { spawn, execFileSync } = require('child_process'), path = require('path'), fs = require('fs');
const [list, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const card = () => { try { return execFileSync('nvidia-smi', ['--query-gpu=memory.free,utilization.gpu', '--format=csv,noheader,nounits'], { windowsHide: true }).toString().split(',').map(Number); } catch { return [0, 100]; } };
const playing = () => { try { return /playing/.test(execFileSync('python', [path.join(__dirname, 'playing.py')], { windowsHide: true }).toString()); } catch { return false; } };
const left = () => JSON.parse(fs.readFileSync(list, 'utf8')).filter((m) => !fs.existsSync(path.join(out, m.file))).length;

(async () => {
  for (let failed = 0; left() && failed < 4;) {
    // Free and quiet for a whole minute before it starts (again).
    for (let calm = 0; calm < 6;) { const [free, load] = card(); calm = free > 9000 && load < 40 && !playing() ? calm + 1 : 0; if (calm < 6) await sleep(10000); }
    // 150 at a time, so the descriptions are ready quickly and a pause never costs much.
    const code = await new Promise((done) => spawn('python', ['-u', path.join(__dirname, 'gen-zimage.py'), list, out, '150', '768x1024'], { windowsHide: true, stdio: 'inherit', env: { ...process.env, HF_HUB_OFFLINE: '1', GAMES_FIRST: '1' } }).on('exit', done).on('error', () => done(1)));
    failed = code && code !== 75 ? failed + 1 : 0;
    console.log(`${new Date().toLocaleTimeString()} ${code === 75 ? 'paused for a game' : code ? `stopped (${code})` : 'part done'}, ${left()} left`);
  }
  console.log(left() ? 'STOPPED' : 'EVERYTHING_DONE');
})();
