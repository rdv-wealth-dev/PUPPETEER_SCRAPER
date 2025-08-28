const puppeteer = require('puppeteer');
const { getMariaDBConnection } = require('./service/sql_conn');
const { insert_query } = require('./service/sql_crud');
const {  convertToYMDNse } = require('./helper/help');

// Connect to MariaDB
getMariaDBConnection();

function formatDate(date) {
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
}

// Launch Puppeteer
(async () => {
    const browser = await puppeteer.launch({
        headless: false,
        slowMo: 50,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-blink-features=AutomationControlled'
        ]
    });

    const page = await browser.newPage();

    await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
    );

    await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
    });

    await page.goto('https://www.niftyindices.com/reports/historical-data', {
        waitUntil: 'domcontentloaded',
        timeout: 0
    });

    // ===== Set Date Once =====
    const today = new Date();
    let yesterday = new Date(today);
    yesterday.setDate(today.getDate() -5);

    await pickDate(page, '#datepickerFrom', yesterday);
    await pickDate(page, '#datepickerTo', today);



    // ===== Get 1st Dropdown Options =====
    const indexTypeValue = await page.$$eval('#ddlHistoricaltypee option', opts =>
        opts.filter(opt => opt.value !== '0')
            .map(opt => ({ value: opt.value, text: opt.textContent.trim() }))
    );

    for (const d1 of indexTypeValue) {
        // console.log(`Selecting Index: ${d1.text}`);
        await page.select('#ddlHistoricaltypee', d1.value);
        await new Promise(resolve => setTimeout(resolve, 1000));

        const subIndexTypeValue = await page.$$eval('#ddlHistoricaltypeeSubindex option', opts =>
            opts.filter(opt => opt.value !== '0')
                .map(opt => ({ value: opt.value, text: opt.textContent.trim() }))
        );
        for (const d2 of subIndexTypeValue) {
            // console.log(`--> Selecting Index Type: ${d2.text}`);
            await page.select('#ddlHistoricaltypeeSubindex', d2.value);

            // Wait for dropdown3 to be populated with new options (other than '0')
            await page.waitForFunction(() => {
                const opts = document.querySelectorAll('#ddlHistoricaltypeeindex option');
                return Array.from(opts).filter(o => o.value !== '0').length > 0;
            }, { timeout: 5000 }).catch(() => console.log("⚠ No sub-index options loaded."));

            const IndexValue = await page.$$eval('#ddlHistoricaltypeeindex option', opts =>
                opts.filter(opt => opt.value !== '0')
                    .map(opt => ({ value: opt.value, text: opt.textContent.trim() }))
            );

            if (IndexValue.length > 0) {
                for (const d3 of IndexValue) {
                    // console.log(`--->  Sub Index: ${d3.text}`);
                    await page.select('#ddlHistoricaltypeeindex', d3.value);
                    await new Promise(resolve => setTimeout(resolve, 1000));
                    // small wait after selection
                    await scrapeAndInsert(page, d1.text, d3.text);
                }
            }
            // } else {
            //     console.log(`---> No Sub Index for: ${d1.text} -> ${d2.text}`);
            //     // await scrapeAndInsert(page, d1.text, d2.text);
            // }
        }
    }

    await browser.close();
    await new Promise(resolve => setTimeout(resolve, 2000));
})();

// ================= Helper Functions =================
async function pickDate(page, inputSelector, dateObj) {
    const day = dateObj.getDate();
    const year = dateObj.getFullYear();

    await page.click(inputSelector);
    await page.waitForSelector('.ui-datepicker-title', { visible: true });

    await page.select('.ui-datepicker-month', String(dateObj.getMonth()));
    await page.select('.ui-datepicker-year', String(year));

    await page.evaluate((day) => {
        const days = [...document.querySelectorAll('.ui-datepicker-calendar td a')];
        const target = days.find(d => d.textContent.trim() === String(day));
        if (target) target.click();
    }, day);

    await new Promise(resolve => setTimeout(resolve, 1000));
}

async function scrapeAndInsert(page, indexName, subIndexName) {
    await page.click('#submit_button');
    await new Promise(resolve => setTimeout(resolve, 3000));

     await page.waitForSelector('#mobiledata');

const result = await page.evaluate(() => {
  const data = {};
  const items = document.querySelectorAll('#mobiledata li');

  items.forEach(li => {
    const value = li.querySelector('span')?.textContent.trim();
    const label = li.querySelector('label')?.textContent.trim().toLowerCase();

    if (!value || !label) return;

    if (label === 'date') data.date = value;
    else if (label.includes('open')) data.open = value;
    else if (label.includes('high')) data.high = value;
    else if (label.includes('low')) data.low = value;
    else if (label.includes('close')) data.close = value;
  });

  return data;
});




    // const result = await page.evaluate(() => {
    //     const rows = Array.from(document.querySelectorAll('table tr'));
    //     console.log('rows:', rows.map(r => r.innerText)); // Convert rows to text for logging

    //     return rows.map(row => {
    //         const cells = Array.from(row.querySelectorAll('td')).map(td => td.innerText.trim());
    //         return {
    //             index_name: cells[0] || '',
    //             date: cells[1] || '',
    //             close: cells[5] || ''
    //         };
    //     });
    // });


    console.log('result---->',result);

    const records = Array.isArray(result) ? result : [result];

if (records.length > 0) {
  for (const element of records) {
    console.log(element?.date, 'date');
    console.log(element?.close, 'close price');

    const formattedDate = convertToYMDNse(element?.date);
    const cleanClose = element?.close?.replace(/,/g, '');

    const param = {
      database: "common",
      tableName: "indexdetails_aug2025",
      columns: `(ticker_name, index_name, date, close_price)`,
      values: `('', '${subIndexName}', '${formattedDate}', '${cleanClose}')`
    };

    try {
      const insertId = await insert_query(param);
      console.log("✅ Inserted:", insertId);
    } catch (error) {
      console.error("❌ Insert Error:", error);
    }
  }
} else {
  console.log(`No data found for ${indexName} -> ${subIndexName}`);
}

}
