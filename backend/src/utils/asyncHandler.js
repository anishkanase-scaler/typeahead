// Wrap an async route handler so a thrown error becomes a clean 500 (not a hung request).
function asyncHandler(fn) {
  return (req, res) =>
    Promise.resolve(fn(req, res)).catch((err) => {
      console.error(err);
      res.status(500).json({ error: 'internal_error', message: err.message });
    });
}

module.exports = asyncHandler;
