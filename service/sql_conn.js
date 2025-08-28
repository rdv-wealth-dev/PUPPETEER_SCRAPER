const XLSX = require("xlsx");
const path = require("path");
const fs = require("fs");
const moment = require("moment");
const mysql = require("mysql");
// const { insert_query, select_query } = require("./sql_crud");
// const tickerList = require("./tickerList.json");

// 📂 Folder containing Excel files
const folderPath = "E:\\test1"; // 👈 fixed path, avoid path.resolve messing with slashes

// Convert Excel serial or string date to 'YYYY-MM-DD'
function toSQLDate(value) {
  if (typeof value === "number" && !isNaN(value)) {
    return moment("1899-12-30").add(value, "days").format("YYYY-MM-DD");
  }
  if (typeof value === "string" && value.trim() !== "") {
    const m = moment(value.trim(), [
      "D/MMM/YY",
      "DD/MMM/YY",
      "DD-MMM-YYYY",
      "D-M-YYYY",
      "D/M/YYYY",
      "YYYY-MM-DD",
      "M/D/YYYY",
    ], true);
    if (m.isValid()) return m.format("YYYY-MM-DD");
  }
  return null;
}

// =========================

let pool;

const connectToMariaDB = () => {
  if (pool) {
    pool.end(err => {
      if (err) console.error("Error closing old pool:", err.message);
    });
  }

  pool = mysql.createPool({
    host: process.env.MY_SQL_HOST || "localhost",
    database: process.env.DB_NAME_1 || "elite_common_db",
    user: process.env.DB_USERNAME || "root",
    password: process.env.DB_PASSWORD || "",
    connectionLimit: 10, // adjust based on load
    waitForConnections: true,
    queueLimit: 0
  });

  // Test a connection
  pool.getConnection((err, connection) => {
    if (err) {
      console.error("❌ DB connection failed:", err.message);
      setTimeout(connectToMariaDB, 10000); // retry after 10s
    } else {
      console.log("✅ DB Maria connection established:", connection.threadId);
      connection.release();
    }
  });
};

connectToMariaDB();
const getMariaDBConnection = () => pool;



// let connection = null;
// const connectToMariaDB = () => {
//   if (connection && connection?.destroy) {
//     connection?.destroy();
//   }

//   connection = mysql.createConnection({
//     host: process.env.MY_SQL_HOST || "localhost",
//     database : process.env.DB_NAME_1 || "elite_common_db",
//     user: process.env.DB_USERNAME || "root",
//     password: process.env.DB_PASSWORD || "",
//   });
//   connection.connect((err) => {
//     if (err) {
//       console.log(err.message);
//       connection.destroy();

//       setTimeout(() => {
//         connectToMariaDB();
//       }, 10000);
//     } else {
//       console.log("DB Maria connection " + connection.state);
//     }
//   });
// };
// connectToMariaDB();
// const getMariaDBConnection = () => connection;
// =============================

// const startAction = async () => {
//   try {
//     if (!fs.existsSync(folderPath)) {
//       console.error(`❌ Folder not found: ${folderPath}`);
//       return;
//     }

//     const files = fs.readdirSync(folderPath).filter((file) => file.endsWith(".xlsx"));
//     console.log(`📂 Found ${files.length} Excel files.`);

//     for (const file of files) {
//       const filePath = path.join(folderPath, file);
//       console.log(`\n📄 Processing file: ${file}`);

//       // Load Excel
//       const workbook = XLSX.readFile(filePath);
//       const sheetName = workbook.SheetNames[0];
//       const worksheet = workbook.Sheets[sheetName];
//       const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

//       console.log(`   → Read ${jsonData.length} rows from Excel.`);

//       for (const row of jsonData) {
//         try {
//           const tickerName = row.TickerName ? String(row.TickerName).trim() : "";
//           const indexName = tickerList[tickerName] || "";
//           const formattedDate = toSQLDate(row.Date);

//           const closePrice = (row.Close ?? row["Close Price"] ?? "")
//             .toString()
//             .replace(/,/g, "")
//             .trim();
//             console.log('row',row);
            

//           if (!tickerName || !indexName || !formattedDate || !closePrice) {
//             console.warn("⚠️ Skipping row with missing/invalid data:", {
//               tickerName,
//               indexName,
//               Date: row.Date,
//               formattedDate,
//               closePrice,
//             });
//             continue;
//           }

//           // 1️⃣ Check duplicate
//           const checkParams = {
//             database: "common",
//             tableName: "indexdetails_august2025",
//             columns: "*",
//             where: `ticker_name='${tickerName}' AND index_name='${indexName}' AND date='${formattedDate}' AND close_price='${closePrice}'`,
//           };

//           const existingRows = await select_query(checkParams);
//           if (Array.isArray(existingRows) && existingRows.length > 0) {
//             console.log(`⚠️ Skipping duplicate: ${tickerName} - ${indexName} - ${formattedDate}`);
//             continue;
//           }

//           // 2️⃣ Insert
//           const insertParams = {
//             database: "common",
//             tableName: "indexdetails_august2025",
//             columns: "(ticker_name, index_name, date, close_price)",
//             values: `('${tickerName}', '${indexName}', '${formattedDate}', '${closePrice}')`,
//           };

//           const insertId = await insert_query(insertParams);
//           console.log(`✅ Inserted row ID: ${insertId}`);
//         } catch (err) {
//           console.error("❌ Insert error:", err.message, "Row:", row);
//         }
//       }
//     }

//     console.log("\n🎯 All files processed successfully!");
//   } catch (err) {
//     console.error("❌ Error processing files:", err.message);
//   }
// };

// setTimeout(() => {
//   startAction();
// }, 1000);


module.exports = {
   getMariaDBConnection
}