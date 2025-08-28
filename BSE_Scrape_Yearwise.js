const puppeteer = require('puppeteer');
const fs = require('fs');
const XLSX = require('xlsx');
const {getMariaDBConnection} = require('./service/sql_conn');
const {insert_query} = require('./service/sql_crud');
const { convertToYMD } = require('./helper/help');
 
getMariaDBConnection();
 
 
function formatDate(date) {
  // Format date as dd/MM/yyyy
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
}
 
function isWeekend(date) {
  const day = date.getDay();
  return day === 0 || day === 6; // Sunday = 0, Saturday = 6
}
 
(async () => {
  const browser = await puppeteer.launch({ headless: false, slowMo: 100 });
  const page = await browser.newPage();
  await page.goto('https://www.bseindia.com/Indices/IndexArchiveData.html', {
    waitUntil: 'networkidle2'
  });
 
  await page.waitForSelector('#ddlIndex');
 
  const indexValues = await page.evaluate(() => {
    const select = document.querySelector('#ddlIndex');
    return Array.from(select.options)
      .map(opt => ({ value: opt.value, text: opt.textContent.trim() }))
      .filter(opt => opt.value !== '0')
      .slice(1);
  });
 
 
  console.log(`Found ${indexValues.length} indices.`);
 
  const today = new Date();
  let tenYearsBack = new Date(today);
  tenYearsBack.setFullYear(today.getFullYear() - 10);

  let twentyYearsBack = new Date(today);
  twentyYearsBack.setFullYear(today.getFullYear() - 20);

  let thirtyYearsBack = new Date(today);
  thirtyYearsBack.setFullYear(today.getFullYear() - 30);

  let fixed1991 = new Date(1991, 0, 1);
 
  const fromDate = formatDate(tenYearsBack);
  const toDate = formatDate(today);
  // console.log(`From Date: ${fromDate}, To Date: ${toDate}`);
  // Fill From Date and To Date
    await pickDate(page, '#txtFromDt', tenYearsBack);
    await pickDate(page, '#txtToDt', today);
    await pickDate(page, '#txtFromDt', twentyYearsBack);
    await pickDate(page, '#txtToDt', today);
    await pickDate(page, '#txtFromDt', thirtyYearsBack);
    await pickDate(page, '#txtToDt', today);
    await pickDate(page, '#txtFromDt', fixed1991);
    await pickDate(page, '#txtToDt', today);
 
  for (const { value, text } of indexValues) {
    console.log(`\nProcessing Index: ${text} (${value})`);
 
    // Select index
    await page.select('#ddlIndex', value);
    await new Promise(resolve => setTimeout(resolve, 3500));
 
    await page.click('input[type="button"][value="Submit"]');
 
    // Wait for table or "No Records Found" message
    await new Promise(resolve => setTimeout(resolve, 3000));
 
    // Scrape data from the correct table (uses td.tdcolumn)
    const result = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('table td.tdcolumn'))
        .reduce((acc, td, index) => {
          const colIndex = index % 5;
          if (colIndex === 0) acc.push({});
          const row = acc[acc.length - 1];
 
          const value = td.textContent.trim();
          if (colIndex === 0) row.date = value;
          else if (colIndex === 1) row.open = value;
          else if (colIndex === 2) row.high = value;
          else if (colIndex === 3) row.low = value;
          else if (colIndex === 4) row.close = value;
 
          return acc;
        }, []);
 
      return rows;
    });
 
    if (result.length === 0) {
      console.log('No data found for this index.');
    } else {
      console.log(`Fetched ${result.length} records for index ${text}.`);
 
      const path = require('path');
      const outputDir = path.resolve(__dirname, 'Scrape_data');
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir);
      }
 
     for (const element of result) {
  console.log("element test =>", element);

  const formattedDate = convertToYMD(element?.date);
  const cleanClose = element?.close.replace(/,/g, ''); // <-- ✅ fix comma issue

  const param = {
    database: "common",
    tableName: "indexdetails_aug2025",
    columns: `(ticker_name , index_name, date , close_price)`,
    values: `('ticker_name', '${text}', '${formattedDate}', '${cleanClose}')`
  };

  try {
    const insertId = await insert_query(param);
    console.log("✅ Inserted:", insertId);
  } catch (error) {
    console.error("❌ Insert Error:", error);
  }
}

    }
   
  }
 await browser.close();
  await new Promise(resolve => setTimeout(resolve, 2000));
}) ();
 
// Select date from calendar picker
async function pickDate(page, inputSelector, dateObj) {
  const day = dateObj.getDate();
  const month = dateObj.toLocaleString('default', { month: 'short' }); // "Aug"
  const year = dateObj.getFullYear();
 
  // 1. Click input to open calendar
  await page.click(inputSelector);
  await page.waitForSelector('.ui-datepicker-title', { visible: true });
 
  // 2. Select month and year from dropdown
  await page.select('.ui-datepicker-month', String(dateObj.getMonth())); // 0-based month
  await page.select('.ui-datepicker-year', String(year));
 
  // 3. Click on the day
  await page.evaluate((day) => {
    const days = [...document.querySelectorAll('.ui-datepicker-calendar td a')];
    const target = days.find(d => d.textContent.trim() === String(day));
    if (target) target.click();
  }, day);
 
  await new Promise(resolve => setTimeout(resolve, 1000));
}
 