const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const moment = require('moment'); // <-- Added moment
const { insert_query, select_query } = require('./service/sql_crud');

// 📂 Folder containing Excel files
const folderPath = path.resolve("E:\\NSE_New_1");  // ✅ Fixed path escaping
console.log("folderPath: ", folderPath);

// ✅ Convert Excel serial or string date to 'YYYY-MM-DD'
function toSQLDate(value) {
  if (typeof value === 'number' && !isNaN(value)) {
    // Excel serial dates start from 1899-12-30
    return moment('1899-12-30').add(value, 'days').format('YYYY-MM-DD');
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const m = moment(value.trim(), [
      'D/MMM/YY', 'DD/MMM/YY', 'DD-MMM-YYYY', 'D-M-YYYY',
      'D/M/YYYY', 'YYYY-MM-DD', 'M/D/YYYY'
    ], true);
    if (m.isValid()) return m.format('YYYY-MM-DD');
  }
  return null;
}

const startAction = async () => {
  try {
    const files = fs.readdirSync(folderPath).filter(file => file.endsWith('.xlsx'));
    console.log(`📂 Found ${files.length} Excel files.`);

    for (const file of files) {
      const filePath = path.join(folderPath, file);
      console.log(`\n📄 Processing file: ${file}`);

      // Load Excel
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      console.log(`   → Read ${jsonData.length} rows from Excel.`);

      // ✅ Collect rows for bulk insert
      let bulkValues = [];

      for (const row of jsonData) {
        try {
          // Normalize columns
          const tickerName = row.TickerName ? String(row.TickerName).trim() : '';
          const indexName = (row.IndexName ?? row['Index Name'] ?? '')
            .toString()
            .trim();
          const formattedDate = toSQLDate(row.Date);

          // Close may contain commas
          const closePrice = (row.Close ?? row['Close Price'] ?? '')
            .toString()
            .replace(/,/g, '')
            .trim();

          console.log('row:', row);

          // if (!tickerName || !indexName || !formattedDate || !closePrice) {
          //   console.warn(`⚠️ Skipping invalid row:`, { tickerName, indexName, Date: row.Date, formattedDate, closePrice });
          //   continue;
          // }

          // 1️⃣ Check duplicate row-by-row
          // const checkParams = {
          //   database: "common",
          //   tableName: "indexdetails_august2025",
          //   columns: "*",
          //   where: `ticker_name='${tickerName}' AND index_name='${indexName}' AND date='${formattedDate}' AND close_price='${closePrice}'`
          // };

          // const existingRows = await select_query(checkParams);
          // if (Array.isArray(existingRows) && existingRows.length > 0) {
          //   console.log(`⚠️ Skipping duplicate: ${tickerName} - ${indexName} - ${formattedDate} - ${closePrice}`);
          //   continue;
          // }

          // 2️⃣ Instead of insert here → push into bulk array
          bulkValues.push(`('${tickerName}', '${indexName}', '${formattedDate}', '${closePrice}')`);

        } catch (err) {
          console.error("❌ Row processing error:", err, "Row:", row);
        }
      }

      // ✅ Bulk insert after loop
      if (bulkValues.length > 0) {
        const insertParams = {
          database: "common",
          tableName: "indexdetails_august2025",
          columns: `(ticker_name, index_name, date, close_price)`,
          values: bulkValues.join(",")
        };

        await insert_query(insertParams);
        console.log(`✅ Bulk inserted ${bulkValues.length} rows from file: ${file}`);
      }
    }

    console.log("\n🎯 All files processed successfully!");
  } catch (err) {
    console.error("❌ Error processing files:", err);
  }
};

setTimeout(() => {
  startAction();
}, 1000);
