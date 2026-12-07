'use strict';

/** Removes credentials from MongoDB connection strings that may appear inside log text. */
function redactText(text) {
  return String(text).replace(/(mongodb(?:\+srv)?:\/\/)[^@\s/]+@/gi, '$1***@');
}

module.exports = { redactText };
