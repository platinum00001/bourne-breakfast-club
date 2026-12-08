// EXAMPLE ONLY (not deployed). Copy to /api/ask.js on Vercel, set env LLM_API_KEY (and LLM_URL / LLM_MODEL for your provider),
// then put "https://YOUR-SITE/api/ask" in content/settings.json -> llmEndpoint. The site calls it only when the keyword helper has no answer.
// Works with any OpenAI-compatible chat-completions endpoint (OpenAI, xAI, OpenRouter, Vercel AI Gateway, ...).
const fs = require('fs'), path = require('path');
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const q = String((req.body && req.body.question) || '').slice(0, 300);
  if (!q) return res.status(400).json({ error: 'question required' });
  const read = f => fs.readFileSync(path.join(process.cwd(), 'content', f), 'utf8');
  const facts = ['settings.json', 'hours.json', 'menu.json', 'specials.json'].map(read).join('\n');
  const r = await fetch(process.env.LLM_URL || 'https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.LLM_API_KEY },
    body: JSON.stringify({ model: process.env.LLM_MODEL || 'gpt-4o-mini', max_tokens: 200, temperature: 0.2, messages: [
      { role: 'system', content: 'You are the friendly helper for Bourne Breakfast Club, a family diner. Answer ONLY from these facts. Never invent prices, hours or menu items. If unsure, tell the guest to call the diner. Keep answers under 60 words.\n\nFACTS:\n' + facts },
      { role: 'user', content: q } ] })
  });
  const j = await r.json();
  res.json({ answer: j.choices && j.choices[0] && j.choices[0].message.content });
};
