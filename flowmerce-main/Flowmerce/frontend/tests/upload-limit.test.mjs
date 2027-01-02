// Run with: node --test tests/upload-limit.test.mjs   (from the frontend folder; no packages needed)
// Next.js cuts an upload off at its own limit without an error, so a picture or Excel file would arrive damaged.
// Its limit must stay above every size the screens accept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import nextConfig from '../next.config.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const passedOnMb = Number(/^(\d+)mb$/.exec(nextConfig.experimental.proxyClientMaxBodySize)?.[1]);

test('the largest Excel file the Data screen accepts is passed on whole', () => {
    const excelMb = Number(/f\.size > (\d+) \* 1024 \* 1024/.exec(read('../src/views/DataReports.jsx'))[1]);
    assert.ok(passedOnMb > excelMb, `Next.js passes on ${passedOnMb} MB, the screen accepts ${excelMb} MB`);
});

test('the largest picture the editor accepts is passed on whole', () => {
    const pictureMb = Number(/MAX_MB = (\d+);/.exec(read('../src/components/ImageSource.jsx'))[1]);
    assert.ok(passedOnMb > pictureMb, `Next.js passes on ${passedOnMb} MB, the screen accepts ${pictureMb} MB`);
});
