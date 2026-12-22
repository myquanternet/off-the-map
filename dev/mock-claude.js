// A stand-in for the Claude page runtime, so the game can be opened in an ordinary browser while you work on it.
// The real game runs as a page inside Claude, which gives it window.claude: shared storage, the player's identity and AI calls.
// This file gives the same three things in a simple local form:
//   db      kept in this browser's localStorage, shared between tabs
//   user    a made-up player; add ?as=u2 (or u3, u4) to the address to play as someone else in another tab
//   sample  a FAKE AI with fixed predictions, so you can see every screen without a model
// Tests can preset window.MOCK_DB (collections) and window.MOCK_REPLIES (AI answers, used in order).
(() => {
  const KEY = 'off-the-map-mock-db';
  const preset = window.MOCK_DB;
  const load = () => {
    if (preset) return preset;
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  };
  let S = load();
  window.MOCK_STATE = () => S;
  const save = () => {
    if (!preset)
      try {
        localStorage.setItem(KEY, JSON.stringify(S));
      } catch {}
  };
  const listeners = {};
  const snap = (c) => ({
    docs: Object.entries(S[c] || {}).map(([id, d]) => ({ id, data: () => d })),
    empty: !Object.keys(S[c] || {}).length,
    metadata: { fromCache: false },
  });
  const fire = (c) => (listeners[c] || []).forEach((f) => f(snap(c)));
  let n = 0;
  const newId = () => 'm' + Date.now().toString(36) + (++n).toString(36);
  const doc = (c, id) => ({
    id,
    set: async (d) => {
      (S[c] ??= {})[id] = d;
      save();
      fire(c);
    },
    update: async (d) => {
      S[c][id] = { ...S[c][id], ...d };
      save();
      fire(c);
    },
    delete: async () => {
      delete S[c][id];
      save();
      fire(c);
    },
  });
  const db = {
    collection: (c) => ({
      doc: () => doc(c, newId()),
      onSnapshot: (f) => {
        (listeners[c] ??= []).push(f);
        setTimeout(() => f(snap(c)), 10);
      },
    }),
    doc: (path) => doc(...path.split('/')),
  };
  // Another tab changed the data: show it here too, as the real shared storage does.
  addEventListener('storage', (e) => {
    if (e.key === KEY && !preset) {
      S = load();
      Object.keys(listeners).forEach(fire);
    }
  });

  const NAMES = { u1: 'Ada', u2: 'Ben', u3: 'Chen', u4: 'Dalia' };
  const meId = new URLSearchParams(location.search).get('as') || 'u1';
  const user = {
    id: async () => meId,
    isOwner: async () => meId === 'u1',
    can: async () => true,
    profiles: async (ids) => Object.fromEntries(ids.map((id) => [id, { name: NAMES[id] || id }])),
  };

  // The fake AI. It reads the same prompts the real one gets and answers in the same JSON shapes.
  const SHOWN = ['A common answer', 'A safe answer', 'A popular answer', 'A polite answer', 'A quick answer'];
  const HIDDEN = ['A clever answer', 'A funny answer', 'A sad answer', 'A big answer', 'A small answer'];
  const norm = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const field = (prompt, label) => {
    const i = prompt.indexOf(label);
    if (i < 0) return undefined;
    try {
      return JSON.parse(prompt.slice(i + label.length).split('\n')[0]);
    } catch {
      return undefined;
    }
  };
  const fake = (prompt) => {
    const next = (card) => ({
      question: `What does “${String(card).replace(/\.$/, '')}” make possible?`,
      taken: SHOWN,
      hidden: HIDDEN,
    });
    if (prompt.includes('"verdict"')) {
      const card = field(prompt, "Player's card: ") ?? '';
      const list = (prompt.match(/Your committed predictions, index 0 to \d+: (.*)/) || [])[1];
      const predictions = list ? JSON.parse(list) : [];
      const played = field(prompt, 'Cards already played here by others: ') || [];
      const match = predictions.findIndex((p) => norm(p) === norm(card));
      if (match >= 0) return { verdict: 'taken', match, why: 'Fake AI: this is one of my predictions, word for word.', ...next(card) };
      if (played.some((p) => norm(p) === norm(card)))
        return { verdict: 'played', match: null, why: 'Fake AI: someone already played these words here.', ...next(card) };
      if (norm(card).length < 3)
        return { verdict: 'thin', match: null, why: 'Fake AI: what exactly do you mean?', ...next(card) };
      return { verdict: 'off', match: null, why: 'Fake AI: these words are not on my list.', ...next(card) };
    }
    if (prompt.includes('The card taken from the deck: ')) return next(field(prompt, 'The card taken from the deck: '));
    if (prompt.includes('"question":""')) return { question: 'What else could be asked here?', taken: SHOWN, hidden: HIDDEN };
    if (prompt.includes('{"hidden":[')) return { hidden: HIDDEN };
    return { taken: SHOWN, hidden: HIDDEN };
  };
  window.MOCK_ASKED = [];
  const sample = {
    json: async (prompt) => {
      window.MOCK_ASKED.push(prompt);
      const queue = window.MOCK_REPLIES;
      if (Array.isArray(queue) && queue.length) return queue.shift();
      await new Promise((r) => setTimeout(r, preset ? 0 : 400));
      return fake(prompt);
    },
  };

  window.claude = { use: async (name) => ({ db, user, sample })[name] };
})();
