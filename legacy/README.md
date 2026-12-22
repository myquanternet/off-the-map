# Off the map

A thinking game played with cards. Before anyone answers a question, the AI writes down the answers it expects. You win by giving an answer it did not predict. Every such answer becomes a card, opens a new question, and grows a tree that all the players continue.

The game is meant to open new ideas, not to justify existing ones. "The map" is what the AI expects people to say. The play is everything outside it.

<p>
<img src="docs/img/table.png" width="270" alt="The table on a phone: how to play, the question, the AI's map with five shown cards and five face-down cards, and the answer field">
<img src="docs/img/off-the-map.png" width="270" alt="After an answer the AI did not predict: a new question, its predictions, and the result 'Off the map!'">
</p>

## How a turn goes

1. A question is on the table.
2. The AI has already written down ten answers it expects. Five are shown, five are face down.
3. The player writes one answer.
4. The AI checks the answer against its list. It can reject the answer only by pointing to a prediction that is already on the list.

An answer that is not on the list becomes a card and opens the next question. A player with no answer can take one of the AI's own cards from the deck for one point, and it becomes the next question.

The full rules, the points, the invitations and the wild card are in [docs/game-and-app.md](docs/game-and-app.md).

## What is here

| Path | What it is |
| --- | --- |
| `en/index.html` | The game in English. One page, no build step. |
| `he/index.html` | The same game in Hebrew, right to left. |
| `dev/` | A stand-in for the Claude runtime, so the page runs in an ordinary browser while you work on it. |
| `tests/` | Checks of the rules: points, invitations, the wild card, the card from the deck. |
| `docs/game-and-app.md` | The game and the app, described in full. |
| `docs/code-guide.md` | A guide to the code: the data, the AI calls, how points are counted. |

## Run it on your computer

You need Python 3 and a browser. Nothing is installed and nothing leaves your computer.

```
python3 dev/serve.py
```

Then open <http://localhost:8000/en/> (Hebrew: `/he/`).

This copy uses a **fake AI** with fixed predictions, so that every screen can be seen without a model: it rejects an answer only when it repeats a prediction word for word. The cards are kept in your browser. To play as a second player, open another tab and add `?as=u2` to the address.

## Run it for real

The game was built to run as a page inside Claude (an artifact). It uses three things the Claude page runtime gives it through `window.claude`:

- `sample`: questions to the model, answered as JSON. This is the AI that deals and judges.
- `db`: storage shared by everyone who can open the page. This is the tree.
- `user`: who the player is, and the players' names.

To get your own table, give `en/index.html` to Claude and ask it to publish the page as an artifact that uses storage, AI calls and the player's identity. Then share the page with the people you want to play with. Every player needs a Claude account. After publishing, put the page's address in the `LINK` line at the top of the script, so that invitations carry the right link.

Running the game outside Claude needs your own versions of those three things. [docs/code-guide.md](docs/code-guide.md) lists exactly what the page calls, and `dev/mock-claude.js` is a small working example.

## Tests

```
pip install playwright
playwright install chromium
python3 tests/test_points.py
```

The tests open both pages, load small stored games and compare the points the page shows with the rules. No AI is called.

## Where things stand

- The points rules pass the tests here, in English and in Hebrew.
- One real game has been played so far: one player, in English, on an earlier version of the page.
- The current pages, the stricter judging and the card from the deck have run only with AI answers given in advance. They have not run with the live model yet.
- No game has been played yet by two real players.
- The English and the Hebrew page are two copies of the same code with different texts. A change to one has to be made in the other.

## Known gaps

- A game has no ending: no rounds, no winner.
- A friend who is invited can fail on purpose, and the inviter gains a point each time.
- A wild card played below 10 points can take a player above 10, for example from 8 to 16. Whether that stays is not decided.
- The page trusts the browser. Anyone who can write to the storage can write any card.
- The game needs a Claude account.

## Taking part

Bug reports, fixes and ideas are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

- The software is under the [MIT licence](LICENSE): the pages' markup, styles and script, `dev/` and `tests/`.
- The game itself is under [Creative Commons Attribution 4.0](LICENSE-CC-BY-4.0): its rules, the texts shown to players, the documentation and the visual design.

Where one file holds both, each licence covers its own part. You may use, change and sell both, as long as you keep the credit:

> Off the map, by myquanternet. https://github.com/myquanternet/off-the-map

Game design: myquanternet. The code was written with Claude.
