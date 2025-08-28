function convertToYMD(dateStr) {
  // Convert dd/MM/yyyy to yyyy-MM-dd
  const [day, month, year] = dateStr.split('/');
  return `${year}-${month}-${day}`;
}

function convertToYMDNse(dateStr) {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-CA'); // en-CA gives YYYY-MM-DD format
}

function toSQLDate(value) {
  // Excel serial -> YYYY-MM-DD
  if (typeof value === 'number' && !isNaN(value)) {
    // Excel day 0 = 1899-12-30
    return moment('1899-12-30').add(value, 'days').format('YYYY-MM-DD');
  }

  // String date -> try common formats
  if (typeof value === 'string' && value.trim() !== '') {
    const m = moment(value.trim(), [
      'D/MMM/YY', 'DD/MMM/YY', 'DD-MMM-YYYY', 'D-M-YYYY',
      'D/M/YYYY', 'YYYY-MM-DD', 'M/D/YYYY'
    ], true);
    if (m.isValid()) return m.format('YYYY-MM-DD');
  }

  return null; // Unparseable
}



module.exports = { convertToYMD,convertToYMDNse };