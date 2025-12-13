// Test script to verify date formatting
const dayjs = require('dayjs');
const customParseFormat = require('dayjs/plugin/customParseFormat');

dayjs.extend(customParseFormat);

function formatDate(dateValue) {
  console.log("Input date value:", dateValue, "Type:", typeof dateValue);
  
  if (!dateValue) return "";

  // Convert to string and clean the input
  const dateStr = String(dateValue).trim();
  if (!dateStr) return "";

  console.log("Cleaned date string:", dateStr);

  // Try specific date formats first with explicit parsing
  const formats = [
    "DD-MM-YYYY",
    "MM-DD-YYYY", 
    "YYYY-MM-DD",
    "DD/MM/YYYY",
    "MM/DD/YYYY",
    "YYYY/MM/DD",
    "YYYY-MM-DDTHH:mm:ss",
    "YYYY-MM-DDTHH:mm:ss.SSS",
  ];

  // Try each format explicitly
  for (const format of formats) {
    const date = dayjs(dateStr, format, true); // strict parsing
    if (date.isValid()) {
      console.log(`Parsed with format ${format}:`, date.format("MMMM D, YYYY"));
      return date.format("MMMM D, YYYY");
    }
  }

  // Try default dayjs parsing
  let date = dayjs(dateStr);
  if (date.isValid()) {
    console.log("Parsed with default dayjs:", date.format("MMMM D, YYYY"));
    return date.format("MMMM D, YYYY");
  }

  // Try native Date parsing as fallback
  const fallbackDate = new Date(dateStr);
  if (!isNaN(fallbackDate.getTime())) {
    const formatted = dayjs(fallbackDate).format("MMMM D, YYYY");
    console.log("Parsed with native Date:", formatted);
    return formatted;
  }

  // If all parsing fails, return a formatted error message
  console.warn(`Unable to parse date: ${dateStr}`);
  return dateStr; // Return original if we can't parse it
}

// Test cases from your problem
console.log("=== Testing date formatting ===");
console.log("Test 1 - August 8, 2025:");
formatDate("2025-08-08"); // HTML date input format

console.log("\nTest 2 - 30-08-2025:");
formatDate("30-08-2025"); // The problematic format

console.log("\nTest 3 - 2025-08-30:");
formatDate("2025-08-30"); // HTML date input format

console.log("\nTest 4 - Various formats:");
formatDate("08-30-2025");
formatDate("30/08/2025");
formatDate("2025/08/30");
