# A guide to the code

Each language is one file: `en/index.html` and `he/index.html`. A file holds the styles, the markup and one script. There is no build step and no library.

The names in the script are short. This guide says what they mean and where to look.

## The page, from top to bottom

The markup follows the order of play. Each block has its styles right above it.

1. Header: the name, one sentence, and the two tabs (`tabt` Table, `tabm` Map of games).
2. `mapv`: the map of all games. Hidden until the Map tab is pressed.
3. `how`: "How to play", shown only to a newcomer.
4. `gamebar`: choosing a game, and the form for a new opening question (`newf`).
5. `score`: the players and their points.
6. `trail`: the path from the opening question to the card on the table.
7. The stage: `from` (the card that was played), `why` (why it was accepted), `q` (the question), `aimap` (the AI's predictions: `hand` shown, `backs` face down, `deck` the confirm panel for taking a card), `res` (the result), `ans` (the answer field, `play`, `wild`), `duel` (the invitation).
8. `next`: the questions already opened from here.
9. `cap`: the box shown from 10 points.
10. `extra`: the branch tree (`tree`, `canvas`) and the rules.

## What the page needs from outside

The script asks for three things with `window.claude.use(name)`. Inside Claude these are real. `dev/mock-claude.js` is a local stand-in for all three.

**`db`**, shared storage:

- `db.collection(name).doc()` gives a new document with an `id`, and `set(data)`, `update(data)`, `delete()`.
- `db.doc('collection/id')` gives an existing document with the same three calls.
- `db.collection(name).onSnapshot(onData, onError)` calls `onData` now and after every change, with `docs` (each has `id` and `data()`), `empty`, and `metadata.fromCache`.

**`user`**, the player:

- `id()`: the player's id.
- `isOwner()`: whether the player owns the page.
- `can('data.write')`: `false` when the player may look but not play.
- `profiles(ids)`: an object from player id to `{ name }`.

**`sample`**, the AI:

- `sample.json(prompt, { cache: false })`: sends a prompt and returns the model's answer as parsed JSON.

`window.claude.hot` is optional. When present, it keeps an unsent answer across a reload.

## The data

Six collections. Every document also carries `by` (the player's id) and `at` (the time in milliseconds), both written by `put()`.

- **`cards`**: one card on the tree.
  - `p`: the parent card's id. Empty for an opening question.
  - `step`: the answer that was played. Empty for an opening question.
  - `q`: the question this card opens.
  - `taken`: the five shown predictions for `q`. `hidden`: the five hidden ones.
  - `src`: the question the answer was given to. It is the parent card, or one of the parent's extra questions.
  - `why`: the AI's one-sentence reason.
  - Flags: `wild` played with the wild card, `dis` opened by disagreeing with the AI, `deck` taken from the deck, `nw` its player was new when it was played, `ex` an example card.
- **`reveals`**: a hidden prediction that was turned over. `src` the question, `i` its index.
- **`tries`**: an answer that was not accepted. `src`, `text`, `v` the verdict (`taken`, `played`, `loose`, `thin`), `why`, and `hit` the prediction it matched.
- **`duels`**: an invitation. `card`, and when the guest failed: `lost` (the guest), `lostAt`, `lostNew`.
- **`busts`**: a wild card that failed. `card`.
- **`hands`**: an extra question at a card, from the earlier rule "draw new cards". The rule was replaced by the card from the deck. The page still reads hands, so that old games keep their questions and their points.

## State in the browser

- `v`: kept in `localStorage`. `v.sel` the card on the table, `v.at` which question is shown at a card that has extra ones, `v.draft` the unsent answer.
- `hit`: the prediction the last answer matched. It is drawn highlighted.
- `pend`: a rejected answer that the player may still open by disagreeing.
- `pick`: the AI card the player tapped, waiting for "Take this card".
- `jp`: the card that was just played, while its result is on screen.
- `wild`: whether the wild card is switched on for the next answer.
- `busy`: a write or an AI call is running. Buttons are locked by `lock()`.

## The script, in order

1. **Small helpers.** `get`, `kids`, `roots`, `path` walk the tree. `who`, `nm`, `of`, `P` turn players and points into words. `hs(card)` lists the questions at a card, and `cur(card)` is the one on show.
2. **Who earned what.** `ok(card)` is a card that counts. `own(card)` is a card the player wrote, so not one from the deck. `winner`, `live` and `duel` read invitations. `tally()` counts the points.
3. **Drawing.** `score()` the points row. `tree()` the branch tree. `draw()` everything on the table. `crumbs()` the path.
4. **The map of games.** `lay()` places every card on rings around the centre. `map()` draws it up to the move chosen on the slider.
5. **Invitations.** `risk()` shows the invitation box and writes the invitation text.
6. **Why a card is here.** `asked`, `reason`, `explain`.
7. **Writing.** `put` saves a document. `add` saves a card and moves to it. `tried` saves a rejected answer. `fail` turns an error into a sentence.
8. **The AI.** `RULE` and `QRULE` are sentences shared by the prompts. `closed(question)` spots a question that is not open, and `reopen()` asks the AI once for a better one.
9. **The buttons.** `play` is the main one: it holds the judging prompt and acts on the verdict. Then `still` (disagree), `decky` (take a card from the deck), `risk` and `back` (invite, cancel), `del` and `undo` (remove a card, put it back), `newf` (deal a new opening question). `fresh` is the old "draw new cards" and its button is always hidden.
10. **Start.** The last block connects to `db`, `user` and `sample`, and listens to the six collections.

## How points are counted

`tally()` does not keep a running total. It rebuilds every player's points from the stored documents each time something changes. It turns the documents into events, sorts them by time, and applies them in order. The order matters because a wild card doubles or clears what a player holds at that moment.

Events at the same moment are applied in this order:

1. `0`: the wild card. A card played with it doubles the player's points. A failed one clears them.
2. `1`: the first-try point, for the earliest attempt a player made at a question. A rejected answer is an attempt. "Say a little more" and a card from the deck are not.
3. `2`: an invitation. Two points each when the guest surprised the AI, one to the inviter when the guest did not.
4. `3`: continuing another player's card, two points each, once for each pair on a card. Also the cost of a card from the deck, and of an old extra question.

`gain()` adds points only while the player is below `CAP`, which is 10. Three things use `g()` directly instead:

- The inviter's points when the guest was a new player. This is the one way to add points from 10 up.
- Every loss.
- The wild card's doubling. It is allowed only below 10, but the result can land above 10.

## The AI calls

Every call asks for JSON only. The prompts are in English in both pages. The Hebrew page adds an instruction to write every string in Hebrew.

- **Deal** (in `newf`): for a new opening question. Returns `taken` and `hidden`.
- **More hidden** (in `play`): for an old card that has shown predictions but no hidden ones. It runs before the player's answer is sent. Returns `hidden`.
- **Judge** (in `play`): gets the path, the question, all ten predictions with their indexes, the cards already played, and the player's card. Returns `verdict` (`off`, `taken`, `played`, `loose`, `thin`), `match` (the index of the matching prediction), `why`, and the next `question` with its `taken` and `hidden`. The page does not trust `taken` without a valid `match`: it treats it as `off`.
- **Reopen** (in `reopen`): gets a closed follow-up question and returns a better `question` with its `taken` and `hidden`.
- **Deck** (in `decky`): gets the prediction a player took and returns the `question` it opens, with `taken` and `hidden`.

## The two languages

The Hebrew page differs from the English one in these places:

- The texts.
- The direction: the page is right to left, the branch tree is mirrored, and the arrow in the path points the other way.
- Hebrew verbs change with gender. So the Hebrew sentences name the card or the answer ("the answer of Dana"), and never say what a player did.
- Open questions. English spots a closed question by its first word (Do, Is, Can and so on). Hebrew has no such word, so the Hebrew page accepts a question only when it starts with a question word (`OPENHE`).
- The storage key in `localStorage`.

## Changing something

- A text: change it in both pages.
- A rule about points: change `tally()` in both pages, then add or change the case in `tests/test_points.py`.
- What the AI is told: the prompts are in `play`, `reopen`, `decky` and `newf`. Keep the JSON shapes, or change the code that reads them.
- A new kind of document: add its listener in the last block, next to the other six.
