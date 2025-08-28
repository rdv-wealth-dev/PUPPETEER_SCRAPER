const {
  connection,
  connection_new,
  connection_lms,
  getMariaDBConnection,
  getMariaCommonDBConnection,
  getOldMySQLDBConnection,
  reConnectToDB,
} = require("../service/sql_conn");

function isSQLQuerySafe(query) {
  if (typeof query !== "string") {
    return false; // Not a string, definitely unsafe
  }

  const normalizedQuery = query.trim().toLowerCase();

  // Basic keyword checks (case-insensitive)
  const unsafeKeywords = [
    "drop",
    "truncate",
    // 'delete',
    // 'update',
    // 'insert',
    "grant",
    "create function",
    "create procedure",
    "alter table",
    "select.*into\\s+outfile", // MySQL outfile
    "select.*into\\s+dumpfile", // MySQL dumpfile
    "copy.*to\\s+program", // Postgres copy to program
    "xp_cmdshell", // SQL server
    "sys.fn_filestream_unc_path", // SQL server
    "kill",
  ];

  for (const keyword of unsafeKeywords) {
    const regex = new RegExp(`\\b${keyword}\\b`, "i"); // Word boundary check
    if (regex.test(normalizedQuery)) {
      return false;
    }
  }

  // Check for UNION SELECT (more complex)
  if (/union\s+select/i.test(normalizedQuery)) {
    return false;
  }

  // Check for multi-statement queries (very basic, not foolproof)
  if (normalizedQuery.includes(";")) {
    const statements = normalizedQuery.split(";");
    if (statements.length > 1) {
      for (let i = 1; i < statements.length; i++) {
        if (statements[i].trim().length > 0) {
          return false;
        }
      }
    }
  }

  // Very basic check for comments that may hide unsafe commands.
  if (
    /\/\*.*(drop|truncate|delete|update|insert|grant|create function|create procedure|alter table|select.*into\s+outfile|select.*into\s+dumpfile|copy.*to\s+program|xp_cmdshell|sys\.fn_filestream_unc_path|kill).*?\*\//i.test(
      normalizedQuery
    )
  ) {
    return false;
  }

  return true; // If no unsafe keywords or patterns are found, assume it's safe (with caveats)
}

const insert_query_bk = async (query_params) => {
  const { tableName, columns, values, database } = query_params;
  const insertId = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";
    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2 || "elite_common_db";
        connect_via = getMariaDBConnection();
        // connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    if (
      !(
        connect_via.state === "connected" ||
        connect_via.state === "authenticated"
      )
    ) {
      reConnectToDB(db_name);
      reject(new Error("Error in connecting to DB reconnecting..."));
      return;
    }

    const query = `INSERT INTO ${db_name}.${tableName} ${columns} VALUES ${values}`;
    console.log("Final SQL =>", query);


    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, results) => {
      // if (err) {
      //   reConnectToDB(db_name);
      //   reject(new Error(`${err.code} , Err No : ${err.errno}`));
      //   return;
      // }
      if (results) {
        resolve(results.insertId);
        return;
      } else {
        reject(new Error(`Error In insert query ${query}`));
        return;
      }
    });
  });
  return insertId;
};

const insert_query = async (query_params) => {
  const { tableName, columns, values, database } = query_params;

  let connect_via;
  let db_name = "";

  switch (database) {
    case "common":
      db_name = process.env.DB_NAME_2 || "elite_common_db";
      connect_via = getMariaDBConnection(); // pool
      break;

    case "lms":
      db_name = process.env.DB_LMS_NAME_3;
      connect_via = getOldMySQLDBConnection(); // maybe still single conn?
      break;

    case "common_new":
      db_name = process.env.DB_NAME_4;
      connect_via = getMariaCommonDBConnection();
      break;

    default:
      db_name = process.env.DB_NAME_1;
      connect_via = getMariaDBConnection();
      break;
  }
  

  const query = `INSERT INTO ${db_name}.${tableName} ${columns} VALUES ${values}`;
  console.log("Final SQL =>", query);

  if (!isSQLQuerySafe(query)) {
    throw new Error("Invalid Query");
  }

  try {
    const results = await new Promise((resolve, reject) => {
      connect_via.query(query, (err, res) => {
        if (err) {
          return reject(new Error(`${err.code} , Err No : ${err.errno}`));
        }
        resolve(res);
      });
    });

    return results.insertId || null;
  } catch (err) {
    console.error("❌ Insert query failed:", err.message);
    throw err;
  }
};

const delete_query = async (query_params) => {
  const { tableName, where_data, database } = query_params;
  const response = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";
    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2;
        connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    if (
      !(
        connect_via.state === "connected" ||
        connect_via.state === "authenticated"
      )
    ) {
      reConnectToDB(db_name);
      reject(new Error("Error in connecting to DB reconnecting..."));
      return;
    }

    //  console.log(process.env.DB_NAME_2)
    const query = `DELETE FROM ${db_name}.${tableName} WHERE ${where_data}`;

    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, result) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.code} , Err No : ${err.errno}`));
        return;
      }
      if (result) {
        resolve(result.affectedRows);
        return;
      }
      resolve(0);
    });
  });
  return response;
};

const update_query = async (query_params) => {
  const { database = "", update, tableName, where_data = "" } = query_params;
  const response = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";
    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2;
        connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    if (
      !(
        connect_via.state === "connected" ||
        connect_via.state === "authenticated"
      )
    ) {
      reConnectToDB(db_name);
      reject(new Error("Error in connecting to DB reconnecting..."));
      return;
    }

    let query = `UPDATE ${db_name}.${tableName} SET ${update} ${where_data}`;

    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, result) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.code} , Err No : ${err.errno}`));
        return;
      }
      if (result) {
        resolve(result.affectedRows);
        return;
      }
      resolve(0);
    });
  });
  return response === 1 ? true : false;
};

const find_data = async (query_params, callback) => {
  const {
    database = "",
    select_data = "*",
    tableName,
    where_data = "",
    limit = "",
    order = "",
  } = query_params;
  const response = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";
    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2 || "elite_common_db";
        connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    // if (
    //   !(
    //     connect_via.state === "connected" ||
    //     connect_via.state === "authenticated"
    //   )
    // ) {
    //   reConnectToDB(db_name);
    //   reject(new Error("Error in connecting to DB reconnecting..."));
    //   return;
    // }

    let query = `SELECT ${select_data} FROM ${db_name}.${tableName} ${where_data} ${order} ${limit}`;

    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, results) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.toString()} , Err No : ${err.errno}`));
        return;
      }
      resolve(results);
    });
  });
  return response;
};

const find_count = async (query_params) => {
  const { database = "", tableName, where_data = "" } = query_params;
  const response = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";

    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2;
        connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    if (
      !(
        connect_via.state === "connected" ||
        connect_via.state === "authenticated"
      )
    ) {
      reConnectToDB(db_name);
      reject(new Error("Error in connecting to DB reconnecting..."));
      return;
    }

    let query = `SELECT COUNT(*) as Count FROM ${db_name}.${tableName} WHERE ${where_data}`;

    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, results) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.code} , Err No : ${err.errno}`));
        return;
      }
      resolve(results);
    });
  });
  return response;
};

const raw_query = async (query, database = "") => {
  let connect_via = getMariaDBConnection();
  let db_name = "";

  switch (database) {
    case "lms":
      connect_via = getOldMySQLDBConnection();
      db_name = process.env.DB_LMS_NAME_3;
      break;
    case "common":
      connect_via = getMariaCommonDBConnection();
      db_name = process.env.DB_NAME_2;
      break;
    default:
      db_name = process.env.DB_NAME_1;
      break;
  }

  if (
    !(
      connect_via.state === "connected" || connect_via.state === "authenticated"
    )
  ) {
    reConnectToDB(db_name);
    return new Error("Error in connecting to DB reconnecting...");
  }

  if (!isSQLQuerySafe(query)) {
    return new Error("Invalid Query");
  }

  const response = await new Promise((resolve, reject) => {
    connect_via.query(query, (err, result) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.toString()}`));
        return;
      }
      resolve(result);
    });
  });
  return response;
};

const truncate = async (query) => {
  const { tableName, database } = query;
  const response = await new Promise((resolve, reject) => {
    let connect_via = getMariaDBConnection();
    let db_name = "";

    switch (database) {
      case "common":
        db_name = process.env.DB_NAME_2;
        connect_via = getMariaCommonDBConnection();
        break;
      case "lms":
        connect_via = getOldMySQLDBConnection();
        db_name = process.env.DB_LMS_NAME_3;
        break;
      case "common_new":
        db_name = process.env.DB_NAME_4;
        connect_via = getMariaCommonDBConnection();
        break;
      default:
        db_name = process.env.DB_NAME_1;
        break;
    }

    if (
      !(
        connect_via.state === "connected" ||
        connect_via.state === "authenticated"
      )
    ) {
      reConnectToDB(db_name);
      reject(new Error("Error in connecting to DB reconnecting..."));
      return;
    }

    const query = `DELETE FROM ${db_name}.${tableName}`;

    if (!isSQLQuerySafe(query)) {
      reject(new Error("Invalid Query"));
      return;
    }

    connect_via.query(query, (err, result) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.code} , Err No : ${err.errno}`));
        return;
      }
      if (result) {
        resolve(result.affectedRows);
        return;
      }
      resolve(0);
    });
  });
  return response;
};

const list_name = async (database) => {
  let connect_via = getMariaDBConnection();
  let db_name = "";

  switch (database) {
    case "common":
      db_name = process.env.DB_NAME_2;
      connect_via = getMariaCommonDBConnection();
      break;
    case "lms":
      connect_via = getOldMySQLDBConnection();
      db_name = process.env.DB_LMS_NAME_3;
      break;
    case "common_new":
      db_name = process.env.DB_NAME_4;
      connect_via = getMariaCommonDBConnection();
      break;
    default:
      db_name = process.env.DB_NAME_1;
      break;
  }

  const response = await new Promise((resolve, reject) => {
    const query = `select * from information_schema.tables`;
    connect_via.query(query, (err, result) => {
      if (err) {
        reConnectToDB(db_name);
        reject(new Error(`${err.code} , Err No : ${err.errno}`));
        return;
      }
      if (result) {
        resolve(result);
        return;
      }
      resolve(0);
    });
  });
  return response;
};

const select_query = async (params) => {
  const { database, tableName, columns = '*', where = '' } = params;
  const connection = getMariaDBConnection(database);

  let query = `SELECT ${columns} FROM ${tableName}`;
  if (where) {
    query += ` WHERE ${where}`;
  }

  return new Promise((resolve, reject) => {
    connection.query(query, (err, results) => {
      if (err) return reject(err);
      resolve(results); // results is an array of rows
    });
  });
};

module.exports = {
  insert_query,
  delete_query,
  update_query,
  find_data,
  find_count,
  raw_query,
  truncate,
  list_name,
  select_query,
};
