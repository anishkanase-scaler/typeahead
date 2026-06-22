// All backend calls. URLs are same-origin (nginx proxies them in Docker;
// the Vite dev proxy forwards them locally).

async function json(res) {
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// Ranking mode is passed as a header so the ROUTE stays GET /suggest?q=...
export function getSuggestions(q, mode) {
  return fetch('/suggest?q=' + encodeURIComponent(q), {
    headers: { 'X-Ranking-Mode': mode },
  }).then(json);
}

export function submitSearch(query) {
  return fetch('/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  }).then(json);
}

export function getTrending() {
  return fetch('/trending').then(json);
}

export function getConfig() {
  return fetch('/config').then(json);
}
