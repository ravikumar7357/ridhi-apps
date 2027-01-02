// Run with: node --test tests/sign-in-gate-file.test.mjs   (from the frontend folder; no packages needed)
// Next.js runs the sign-in gate only when its file has the name that version looks for. With the wrong name nothing
// fails: every page is simply served without sign-in. So the name and the Next.js version must change together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const at = (path) => new URL(path, import.meta.url);
const PROXY_SINCE = 16;

test('the installed Next.js is one that runs the sign-in gate under the name proxy.js', () => {
    const lock = JSON.parse(readFileSync(at('../package-lock.json'), 'utf8'));
    const major = Number(lock.packages['node_modules/next'].version.split('.')[0]);
    assert.ok(major >= PROXY_SINCE, `Next.js ${major} ignores src/proxy.js: the app would be open without sign-in`);
});

test('there is one sign-in gate file, and it exports the function Next.js calls', () => {
    assert.ok(!existsSync(at('../src/middleware.js')), 'the old name must not come back beside the new one');
    assert.match(readFileSync(at('../src/proxy.js'), 'utf8'), /^export async function proxy\(request\)/m);
});
