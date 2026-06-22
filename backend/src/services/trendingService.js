// Trending list for the UI section: the queries with the most RECENT activity
// (recent_count), which the decay job fades over time.
const config = require('../config');
const db = require('../db/queries');

async function top() {
  const items = await db.topTrending(config.maxSuggestions);
  return {
    items: items.map((i) => ({
      query: i.query,
      count: i.total_count,
      recent: i.recent_count,
    })),
  };
}

module.exports = { top };
