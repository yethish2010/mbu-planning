import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(90000);

  try {
    // Login
    console.log('Logging in...');
    await page.goto('http://localhost:3008/login', { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', 'admin@smartcampus.ai');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(3000);
    console.log('URL after login:', page.url());

    // Navigate to timetable
    console.log('Navigating to /timetable...');
    await page.goto('http://localhost:3008/timetable', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // Wait for "Loading Timetable..." to APPEAR first (confirms React mounted)
    console.log('Waiting for React to mount and show loading state...');
    await page.waitForFunction(
      () => document.body.innerText.includes('Loading Timetable') || document.body.innerText.includes('Verifying') || document.querySelectorAll('select').length > 0,
      { timeout: 30000, polling: 500 }
    );
    console.log('React mounted. Current text snippet:', (await page.evaluate(() => document.body.innerText.slice(0, 100))));

    // Now wait for all loading phases to complete
    console.log('Waiting for all loading to finish...');
    await page.waitForFunction(
      () => !document.body.innerText.includes('Loading Timetable') && !document.body.innerText.includes('Verifying dependencies'),
      { timeout: 120000, polling: 2000 }
    );
    console.log('All loading complete!');
    await page.waitForTimeout(2000);

    await page.screenshot({ path: 'ss_01_loaded.png', fullPage: false });

    // Look for dropdowns (custom or native)
    const selects = await page.locator('select').all();
    const comboboxes = await page.locator('[role="combobox"]').all();
    console.log(`Found ${selects.length} selects, ${comboboxes.length} comboboxes`);

    // Try selecting from native selects
    for (let i = 0; i < selects.length; i++) {
      const opts = await selects[i].locator('option').all();
      const id = await selects[i].getAttribute('id') || `select-${i}`;
      console.log(`Select[${i}] "${id}" - ${opts.length} options`);
      if (opts.length > 1) {
        await selects[i].selectOption({ index: 1 });
        await page.waitForTimeout(800);
      }
    }

    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'ss_02_selected.png', fullPage: true });

    // Extract time slots
    const bodyText = await page.evaluate(() => document.body.innerText);
    const timeSlots = [...new Set((bodyText.match(/\d{2}:\d{2}[-–]\d{2}:\d{2}/g) || []))].sort();

    console.log('\n=== TIME SLOTS ON PAGE ===');
    timeSlots.forEach(s => console.log(' ', s));

    const profileSlots = ['09:00-10:00','10:00-11:00','11:30-12:30','12:30-13:30','14:45-15:45','15:45-16:45'];
    const defaultSlots = ['09:00-09:55','09:55-10:50','11:10-12:05','12:05-13:00','14:15-15:10','15:10-16:05'];

    const hasProfile = timeSlots.some(s => profileSlots.includes(s));
    const hasDefault = timeSlots.some(s => defaultSlots.includes(s));

    console.log('\n=== RESULT ===');
    if (hasProfile && !hasDefault) {
      console.log('✅ FIX VERIFIED: Showing correct timing profile slots!');
    } else if (hasDefault) {
      console.log('❌ STILL BROKEN: Showing default fallback slots');
    } else {
      console.log('⚠️  No slot grid visible. Page excerpt:');
      console.log(bodyText.slice(0, 800));
    }

  } catch (err) {
    console.error('Error:', err.message);
    await page.screenshot({ path: 'ss_error.png', fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
  }
})();
