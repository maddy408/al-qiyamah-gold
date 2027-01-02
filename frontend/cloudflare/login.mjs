// Signs in to Cloudflare: opens the sign-in page in Google Chrome and saves the link in LOGIN-LINK.txt.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
const cmd = process.env.LOGIN_TEST_CMD || 'npx --yes wrangler@4.45 login --browser=false';
const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).map((p) => p + '\\Google\\Chrome\\Application\\chrome.exe').find((p) => existsSync(p));
const child = spawn(cmd, { shell: true, stdio: ['inherit', 'pipe', 'pipe'] });
let seen = '', done = false;
function read(chunk) {
	process.stdout.write(chunk);
	seen += chunk;
	const link = !done && seen.match(/(https:\/\/dash\.cloudflare\.com\/oauth2\/auth[^\s\x1b]+)[\s\x1b]/);
	if (!link) return;
	done = true;
	writeFileSync('LOGIN-LINK.txt', link[1]);
	if (chrome) { spawn(chrome, [link[1]], { detached: true, stdio: 'ignore' }).unref(); console.log('\nOpened in Google Chrome. Press Allow there within 2 minutes.'); }
	else console.log('\nChrome was not found. Open the link above yourself.');
}
child.stdout.setEncoding('utf8').on('data', read);
child.stderr.setEncoding('utf8').on('data', read);
child.on('close', (code) => { writeFileSync('LOGIN-LINK.txt', ''); process.exit(code ?? 1); });
