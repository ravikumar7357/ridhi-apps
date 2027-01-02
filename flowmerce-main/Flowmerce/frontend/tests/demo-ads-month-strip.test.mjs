// Run with: node --test tests/demo-ads-month-strip.test.mjs   (from the frontend folder; no packages needed)
// The Ads Overview's Month strip on sample data, on set days. In its own file, so its own process: the sample account
// keeps its figures once worked out, and figures from a pretended day must not reach the other Ads tests.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { demoRequest, resetDemo } from '../src/demo/index.js';
import { groupStrip, stripFrom } from '../src/lib/cro.js';

const get = (p) => demoRequest('GET', p);

/** Runs `check` with the clock set to noon UTC on that day. */
async function onDay(day, check) {
    mock.timers.enable({ apis: ['Date'], now: Date.parse(`${day}T12:00:00Z`) });
    try {
        resetDemo();
        await check();
    } finally {
        mock.timers.reset();
        resetDemo();
    }
}

// The 1st of a month once showed 11 months, so the day is set here instead of being whatever day the tests run.
for (const today of ['2027-01-01', '2027-01-02', '2027-01-31', '2027-02-01', '2028-02-29', '2028-03-01']) {
    test(`the Month strip has 12 months of sample days on ${today}, for one brand and for both`, () => onDay(today, async () => {
        assert.equal((await get('/ads/settings?brand=ridhi')).today, today);
        const from = stripFrom('month', today);
        for (const path of [`/ads/days?brand=ridhi&platform=all&from=${from}&to=${today}`, `/ads/company-days?from=${from}&to=${today}`]) {
            const { trend } = await get(path);
            assert.equal(trend[0].date, from, path);
            const months = groupStrip(trend, 'month', today, 12, { field: 'sales_ex_bulk', sums: ['spend'] });
            assert.equal(months.length, 12, path);
            assert.equal(months.at(-1).from, `${today.slice(0, 7)}-01`, `${path}: the last month is this one`);
        }
    }));
}

test('sample days asked up to today end with today, empty so far; asked up to an earlier day they end there', () => onDay('2027-01-01', async () => {
    const upToToday = await get('/ads/days?brand=ridhi&platform=all&from=2026-12-30&to=2027-01-01');
    assert.deepEqual([upToToday.to, upToToday.days, upToToday.trend.length], ['2027-01-01', 3, 3]);
    const today = upToToday.trend.at(-1);
    assert.deepEqual([today.date, today.spend, today.sales_ex_bulk, today.orders, today.mer_ex_bulk], ['2027-01-01', 0, 0, 0, null]);
    assert.ok(upToToday.trend[1].sales_ex_bulk > 0, 'yesterday has sales');
    const earlier = await get('/ads/days?brand=ridhi&platform=all&from=2026-12-29&to=2026-12-30');
    assert.deepEqual([earlier.to, earlier.trend.length], ['2026-12-30', 2]);
}));
