import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(90000);

  try {
    // Login
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', 'admin@smartcampus.ai');
    await page.fill('input[type="password"]', 'admin123');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(3000);

    // Navigate to timetable
    await page.goto('http://localhost:3000/timetable', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);

    // Wait for loading to start then finish
    await page.waitForFunction(
      () => document.body.innerText.includes('Timetable View') && document.querySelectorAll('select').length > 0,
      { timeout: 30000, polling: 500 }
    );
    await page.waitForFunction(
      () => !document.body.innerText.includes('Loading Timetable') && !document.body.innerText.includes('Verifying dependencies'),
      { timeout: 120000, polling: 2000 }
    );
    await page.waitForTimeout(2000);

    // Scroll down to see the timetable grid
    await page.evaluate(() => window.scrollBy(0, 700));
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'ss_grid_top.png', fullPage: false });

    // Get all text from within the timetable grid area
    const gridText = await page.evaluate(() => {
      // Look for time pattern in ALL elements
      const allElements = document.querySelectorAll('*');
      const times = new Set();
      for (const el of allElements) {
        if (el.children.length === 0) { // leaf nodes
          const text = el.textContent || '';
          const matches = text.match(/\d{2}:\d{2}[-–]\d{2}:\d{2}/g);
          if (matches) matches.forEach(m => times.add(m));
        }
      }
      return [...times].sort();
    });

    console.log('Time slots found in DOM:', gridText);

    const profileSlots = ['09:00-10:00','10:00-11:00','11:30-12:30','12:30-13:30','14:45-15:45','15:45-16:45'];
    const defaultSlots = ['09:00-09:55','09:55-10:50','11:10-12:05','12:05-13:00','14:15-15:10','15:10-16:05'];

    const hasProfile = gridText.some(s => profileSlots.includes(s));
    const hasDefault = gridText.some(s => defaultSlots.includes(s));

    if (hasProfile && !hasDefault) {
      console.log('✅ FIX VERIFIED: Correct timing profile slots showing!');
    } else if (hasDefault) {
      console.log('❌ STILL BROKEN: Default slots showing');
    } else {
      console.log('⚠️  No time slots in DOM. Dumping timetable section HTML...');
      const html = await page.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        return main.innerHTML.slice(0, 3000);
      });
      console.log(html.slice(0, 2000));
    }

    // Also take a screenshot with the grid visible - scroll to middle of page
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(500);
    const gridShot = await page.screenshot({ path: 'ss_grid_close.png', clip: { x: 260, y: 0, width: 1140, height: 900 } });
    console.log('Close-up screenshot saved to ss_grid_close.png');

  } catch (err) {
    console.error('Error:', err.message);
    await page.screenshot({ path: 'ss_error2.png', fullPage: true }).catch(() => {});
  } finally {
    await browser.close();
  }
})();
