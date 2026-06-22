// Trim + lowercase, so "IPhone", "iphone " and "iphone" are the same query.
function normalize(text) {
  return (text == null ? '' : String(text)).trim().toLowerCase();
}

module.exports = { normalize };
