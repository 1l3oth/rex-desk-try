// One-time try on a clean Windows machine at GitHub, after the installer has run. Not part of the repository.
// node try-own-program.mjs <checkout of the branch> <installed rex-desk.exe> <folder for pictures and the report>
// Answers every --rex-... command of #L2211 for real, takes a picture of a notification and of the folder window, and then watches
// for three minutes which programs start while the app is open and nobody presses anything.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, exe, out] = process.argv.slice(2).map(item => path.resolve(item));
mkdirSync(out, { recursive: true });
const lines = [], sleep = ms => new Promise(done => setTimeout(done, ms));
const say = (good, what, more = '') => { lines.push(`${good ? 'ok  ' : 'FAIL'} ${what}${more ? `: ${more}` : ''}`); console.log(lines.at(-1)); };
const own = (args, input = '', env = process.env) => { const from = Date.now(), done = spawnSync(exe, args, { input, env, encoding: 'utf8', windowsHide: true, timeout: 60000 }); return { ...done, ms: Date.now() - from }; };
const ps = script => spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, timeout: 120000 }).stdout.trim();
const picture = name => ps(`Add-Type -AssemblyName System.Windows.Forms, System.Drawing; $s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $b = New-Object System.Drawing.Bitmap $s.Width, $s.Height; [System.Drawing.Graphics]::FromImage($b).CopyFromScreen($s.Location, [System.Drawing.Point]::Empty, $s.Size); $b.Save('${path.join(out, name)}')`);
const row = text => { const [pid, parent, started, cpu, memory, name, cmd] = text.split('\t'); return { pid: +pid, parent: +parent, started: +started, cpu: +cpu, memory: +memory, name, cmd }; };

// What runs here.
const all = own(['--rex-programs']), rows = (all.stdout || '').split('\n').slice(1).filter(Boolean).map(row), me = rows.find(item => item.pid === process.pid);
say(all.status === 0 && rows.length > 20, 'the list of programs', `${rows.length} in ${all.ms} ms`);
say(me && me.name.toLowerCase() === path.basename(process.execPath).toLowerCase() && me.parent === process.ppid && me.cmd.includes('try-own-program'), 'this program in it', JSON.stringify(me));
say(me && Math.abs(me.started - (Date.now() - process.uptime() * 1000)) < 5000 && me.memory > 1e6, 'its start and its memory');
const one = own(['--rex-programs', String(process.pid)]).stdout.split('\n').slice(1).filter(Boolean); say(one.length === 1 && row(one[0]).pid === process.pid, 'one program by its number');
say(own(['--rex-programs', '4294967292']).stdout.trim() === 'programs', 'a number nobody has');

// The sign-in shortcut.
const link = path.join(out, 'Rex Desk ខ្មែរ.lnk'), made = own(['--rex-autostart', link]);
say(made.status === 0 && existsSync(link), 'the shortcut', made.stderr);
// WScript reads no Khmer path, so it gets a copy with a plain name.
const read = ps(`Copy-Item -LiteralPath '${link}' '${path.join(out, 'link.lnk')}'; $l = (New-Object -ComObject WScript.Shell).CreateShortcut('${path.join(out, 'link.lnk')}'); "$($l.TargetPath) $($l.Arguments)"`);
say(read.toLowerCase() === `${exe} --background`.toLowerCase(), 'it starts Rex Desk in the background', read);

// The old startup entry.
const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', there = () => spawnSync('reg.exe', ['query', RUN, '/v', 'Rex Desk Jev'], { windowsHide: true }).status === 0;
spawnSync('reg.exe', ['add', RUN, '/v', 'Rex Desk Jev', '/d', 'x', '/f'], { windowsHide: true }); const before = there(), gone = own(['--rex-forget-jev']);
say(before && gone.status === 0 && !there() && own(['--rex-forget-jev']).status === 0, 'the old startup entry goes, and a second time is fine');

// A server that takes over.
const folder = path.join(out, 'server ខ្មែរ'), log = path.join(out, 'new-server.log'), told = path.join(out, 'server.json'); mkdirSync(path.join(folder, 'src'), { recursive: true });
writeFileSync(path.join(folder, 'package.json'), '{"type":"module"}');
writeFileSync(path.join(folder, 'src', 'server.js'), `import { writeFileSync } from 'node:fs'; console.log('line of the log'); writeFileSync(process.env.REX_TOLD, JSON.stringify({ port: process.env.PORT, secret: process.env.NOT_NAMED || '', path: Boolean(process.env.Path || process.env.PATH), cwd: process.cwd() })); setTimeout(() => {}, 20000);`);
// As src/native.js does it: with open lines the new server would hold them, and this would wait for its end.
const asked = Date.now(), served = spawnSync(exe, ['--rex-serve', process.execPath, folder, log, 'PORT', 'REX_TOLD'], { env: { ...process.env, PORT: '4399', REX_TOLD: told, NOT_NAMED: 'must not arrive' }, windowsHide: true, stdio: 'ignore', timeout: 30000 });
served.ms = Date.now() - asked;
for (let at = 0; at < 50 && !existsSync(told); at++) await sleep(200);
await sleep(300); const heard = existsSync(told) ? JSON.parse(readFileSync(told, 'utf8')) : {};
say(served.status === 0 && served.ms < 5000 && heard.port === '4399' && heard.secret === '' && heard.path && heard.cwd === folder, 'a new server with only the named settings', `${served.ms} ms ${JSON.stringify(heard)}`);
say(existsSync(log) && readFileSync(log, 'utf8').trim() === 'line of the log', 'its log', existsSync(log) ? readFileSync(log, 'utf8').slice(0, 300) : 'none');

// A notification, as the app writes it.
const { toastXml } = await import(pathToFileURL(path.join(repo, 'src', 'notify.js')));
const shown = own(['--rex-toast'], toastXml('Rex Agent', 'I finished the coupon page. <b>&</b> "quotes" ខ្មែរ 한국어 😀', { link: 'rexdesk://open/tasks' }));
await sleep(2000); picture('notification.png'); say(shown.status === 0 && shown.stdout === 'shown', 'the notification, see notification.png', shown.stderr);
say(own(['--rex-toast'], 'no xml').status !== 0, 'broken text is refused');

// The folder window: a picture, then Escape closes it.
const picker = spawn(exe, ['--rex-folder', 'Choose a folder ខ្មែរ'], { windowsHide: true }); let words = ''; picker.stdout.on('data', part => { words += part; });
const closed = new Promise(done => picker.on('exit', done)); await sleep(5000); picture('folder-window.png');
ps("(New-Object -ComObject WScript.Shell).SendKeys('{ESC}')"); const code = await Promise.race([closed, sleep(20000).then(() => 'still open')]); if (code === 'still open') picker.kill();
say(code === 0 && words === '', 'the folder window closes with nothing, see folder-window.png', `${code} ${words}`);

// The app is open and nobody presses anything. Windows itself writes down every program that starts.
const starts = path.join(out, 'starts.txt');
const watch = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Register-CimIndicationEvent -Query 'SELECT * FROM Win32_ProcessStartTrace' -SourceIdentifier p; $end = (Get-Date).AddSeconds(215); while ((Get-Date) -lt $end) { $e = Wait-Event -SourceIdentifier p -Timeout 2; if ($e) { $n = $e.SourceEventArgs.NewEvent; Add-Content '${starts}' "$($n.ProcessID) $($n.ParentProcessID) $($n.ProcessName)"; Remove-Event -EventIdentifier $e.EventIdentifier } }`], { windowsHide: true, stdio: 'ignore' });
await sleep(8000); const app = spawn(exe, [], { detached: true, stdio: 'ignore' }); app.unref(); await sleep(60000); picture('app-open.png'); await new Promise(done => watch.on('exit', done));
const began = existsSync(starts) ? readFileSync(starts, 'utf8').split(/\r?\n/).filter(Boolean).map(text => { const [pid, parent, ...name] = text.split(' '); return { pid: +pid, parent: +parent, name: name.join(' ') }; }) : [];
const family = new Set([app.pid]); for (const item of began) if (family.has(item.parent)) family.add(item.pid);
const ours = began.filter(item => family.has(item.pid)), loud = ours.filter(item => /^(powershell|pwsh|reg|tasklist|wmic|cmd|wscript|cscript|schtasks)\.exe$/i.test(item.name));
say(ours.length > 0, 'programs the app started in three minutes', ours.map(item => item.name).join(', '));
say(ours.length > 0 && !loud.length, 'none of them is PowerShell, cmd, reg or tasklist', loud.map(item => item.name).join(', '));

writeFileSync(path.join(out, 'report.txt'), `${os.release()}\n${lines.join('\n')}\n`);
process.exit(lines.some(line => line.startsWith('FAIL')) ? 1 : 0);
