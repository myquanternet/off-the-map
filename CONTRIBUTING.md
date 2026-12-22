# Taking part

Thank you for looking at the game.

## Before you start

- **A bug or a small improvement:** open a pull request.
- **A change to the rules:** open an issue first and describe it. The rules are the author's design, and a rule that looks small often changes how the points add up.

## How to work on it

1. Run the page on your computer: `python3 dev/serve.py`, then open <http://localhost:8000/en/>.
2. Make the change in `en/index.html`. Each page is one file, and there is no build step.
3. Make the same change in `he/index.html`. The two pages are the same code with different texts. If you cannot write the Hebrew text, say so in the pull request and leave the English text in its place.
4. Run the tests: `python3 tests/test_points.py`. If you changed a rule, change or add the case for it in `tests/test_points.py`.
5. Look at the page at a phone width, about 390 pixels. Most players are on a phone.

[docs/code-guide.md](docs/code-guide.md) explains where things are.

## What to keep

- Plain words. A player should understand every sentence on first reading.
- What is not needed now is not shown. The page shows a newcomer very little.
- The result of an answer appears next to where the player tapped.
- The AI may reject an answer only by pointing to a prediction it wrote down before the answer.

## Licence of what you send

By sending a change you agree that it is published under the licences of this repository: MIT for code, and CC BY 4.0 for rules, texts and design.
