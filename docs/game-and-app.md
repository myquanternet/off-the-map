# Off the map: the game and the app

## In short

"Off the map" is a thinking game played with cards, in which the player wins by giving an answer the AI did not predict. Before anyone answers a question, the AI writes down the answers it expects. Every answer that was not on its list becomes a card, opens a new question, and grows a shared tree that all the players continue.

The app is a web page built first for the phone. It runs inside Claude, and it has an English version and a Hebrew version, מחוץ למפה.

## The idea

The game is meant to open new ideas, not to justify existing ones.

- "The map" is the set of answers the AI expects, which are the answers people give most often.
- An answer that is on the map does not move the game forward. An answer that is off the map opens a new direction.
- The AI does not answer for the player. It shows which answers are expected, and the player looks beyond them.
- Every new question stays inside the theme of the opening question, so the game does not scatter.

## How a turn goes

One turn is a question, one answer from the player, and a decision by the AI.

```mermaid
flowchart TD
  Q[A question on the table] --> D[The AI writes down ten answers<br>five face up, five face down]
  D --> A[The player writes one answer]
  A --> C{The AI checks it<br>against its list}
  C -->|not on the list| OFF[Off the map!<br>new card, new question]
  C -->|matches a prediction| T[The AI predicted this]
  C -->|someone already gave it| P[This card was already played]
  C -->|no link to the question| L[Too far from the question]
  C -->|says too little| S[Say a little more<br>does not count as a try]
  OFF --> Q
  T --> R[Try again, disagree with the AI,<br>or take a card from the deck]
  P --> R
  L --> R
```

Only the first result adds a card to the tree and returns the player to a new question.

1. **An opening question.** Any player can start a game by writing a question and pressing "Deal the cards".
2. **The AI deals.** It writes down ten answers it expects. Five are shown as face-up cards, and five stay face down.
3. **The player answers.** The player writes an answer and presses "Play this card".
4. **The AI decides.** It checks whether the answer is already on its list. It checks the meaning, not the wording.

### The five possible results

- **"Off the map!"** The answer was not on the list. It becomes a card on the tree, and the AI explains why in one sentence. The card opens a new question, and the player moves to it at once.
- **"The AI predicted this".** The answer matches a prediction, and the matching card is highlighted. A hidden prediction that was hit turns over and stays face up for all the players.
- **"This card was already played".** Someone has already given this answer to the question, or the answer repeats an earlier card on the path.
- **"Too far from the question".** The answer has no link to the question.
- **"Say a little more".** The answer says too little, and the AI asks what is meant. This does not count as a try, and the text stays in the field.

### After an answer that was not accepted

- The player can try again. Only a first try earns the point.
- The player can disagree with the AI and open the branch. The branch opens, without a point.
- The player can take a card from the deck, for one point.

### No answer: a card from the deck

A player who has no answer can take one of the AI's answers, and it becomes the next question.

- The player can take a face-up card or a face-down card, by tapping the card and confirming.
- The card becomes a card on the tree, in the name of the player who took it, and the AI opens a new question from it.
- This creates a new branch on the tree, tied to the previous question.
- A face-down card that is taken turns over and stays face up for all the players.
- A card that has been taken cannot be taken again. Tapping it leads to the question it opened, at no cost.

## What the AI does

The AI has three roles: it deals, it judges and it asks.

- **It deals.** For every question it writes down ten predictions before anyone answers. These are the answers people give most often.
- **It commits in advance.** It can reject an answer only by pointing to a prediction that is already on its list. If there is no such prediction, the answer is accepted.
- **It judges meaning.** Another wording of the same idea, or the same idea at another scale, counts as an existing prediction.
- **It gives a reason.** For every decision it writes one plain sentence, and the sentence is saved with the card.
- **It asks open questions.** A new question starts with a question word, cannot be answered with yes or no, and does not offer two options to choose from. A closed question is rewritten before anyone sees it.
- **It stays on the theme.** Every new question stays inside the theme of the opening question.
- **It takes no instructions from the player.** A player's text is material for the game only.

In the Hebrew version the AI writes everything in Hebrew.

## Points, invitations and the wild card

Points come from surprising the AI, from continuing other players' cards, and from inviting players.

### Points

- Surprising the AI on the first try at a question: one point.
- Continuing from another player's card: 2 points for each of the two, once per card.
- Taking a card from the deck costs one point.
- From 10 points up, only inviting a player who has not played yet adds points.
- "First try" is counted separately for each player and each question. An answer that was rejected counts as a try.
- A player who removes their own card and answers the same question again does not get the point a second time.

### Invitations

- A player whose card opened a question can invite someone to it.
- The app prepares an invitation text with the question, the face-up answers and a link. The player copies it and sends it themselves.
- The guest has one try. If the guest surprises the AI, each of the two gets 2 points. If not, the player who invited gets one point.
- A guest who surprises the AI also gets the point for a first try, so 3 points in all.
- The invitation closes with the first answer another player gives to the question, whether it was accepted or not.
- An open invitation can be cancelled, and a new one can be sent after an invitation has closed.

### The wild card

The Hebrew app calls it the joker.

- The wild card can be played only on the first try at a question, and only with at least one point.
- If the player surprises the AI, all their points are doubled. If not, all their points are lost.
- Before the card is played, the app shows how many points the player has now, how many there will be after a success, and zero after a failure.
- From 10 points up the wild card is closed.

### A card from the deck

- The card belongs to the player who took it. When another player answers the question the card opened, each of the two gets 2 points.
- Taking the card earns no points in itself: there is no point for a surprise, and no 2 points for continuing another player's card.
- Taking a card does not count as a try at the question, and does not answer an invitation.
- A player cannot remove a card they took from the deck.

## The shared tree

Every game is one tree, which all the players see and continue.

- The tree starts with an opening question. Every accepted card opens a new question, and every further answer to the same question opens a branch.
- Branches never close. Any player can answer any question on the tree, at any time.
- Every card shows the player's name and the AI's reason.
- A player can remove their own card as long as nobody has continued from it, and can put it back right afterwards.
- Rejected answers are saved too, with the prediction they matched.
- Several games can run side by side, each with its own opening question.

## The app

The app is a single web page, in one column, built first for the phone.

### Principles

- What is not needed now is not shown. The points appear after the first answer, and the wild card only when it can be played.
- The result appears right above the answer field, next to where the player tapped.
- In the Hebrew version everything is written from right to left.

### The screens and areas, in page order

1. **Header.** The name of the game, the one-sentence explanation, and two tabs: "Table" and "Map of games".
2. **"How to play".** Shown only to someone who has not played yet: three steps, one example, and the button "Got it".
3. **Choosing a game.** The list of games, and the option to start a new question.
4. **Points.** All the players and their points, with a bar that fills up to 10.
5. **The path.** A short line from the opening question to the current card. Tapping a card opens it.
6. **The card that was played.** Who answered and what they answered. Under it, "Why was this card accepted?", with the question, the reason and the predictions.
7. **The question card.** The current question, in large type.
8. **"The AI's map".** A dashed frame, holding the five face-up cards and a row of face-down cards. Tapping a card offers to take it from the deck.
9. **The result.** The AI's decision, the reason, the points and the next question.
10. **"Your answer".** A writing field, the button "Play this card", and the wild card.
11. **Invitation.** A link for inviting, the invitation text to copy, and a way to cancel.
12. **The next questions.** The answers already given to the question, and the questions they opened.
13. **The 10-point box.** Appears from 10 points, with the button "Invite a new player".
14. **"More: the branches and the rules".** The branch tree of the current game, removing a card, and the rules.
15. **"Map of games".** All the games in one picture: a colour for each player, a red square for a question, a star for a wild card, a hollow circle for a card from the deck, and a dashed ring for an open invitation. The tree can be watched growing card by card.

### The design

A blue card table with map lines, white cards with a red edge, and gold for a win. The answers the AI expects sit inside a dashed frame, and the player's card sits outside it. Titles and questions are set in Frank Ruhl Libre, and the rest of the text in Assistant.

## What is saved and who sees it

Everything that happens in the game is saved in a shared store, and anyone who can open the page sees it.

- Saved: the cards, the questions, the predictions, the reasons, the invitations, the wild cards that failed and the rejected answers.
- Every card is shown with the player's name, as it appears in their Claude account.
- With every answer or card taken from the deck, the cards on that path are sent to Claude so that the AI can decide.
- Playing requires being signed in to a Claude account.
- A draft of an answer is saved only in the player's browser.

## What has been tested, and what is still open

The points rules have been tested. The current pages with the real AI, and a game with a second player, have not been tested yet.

### Tested

- The points, in every case in the rules, with the automatic tests in `tests/`.
- The Hebrew version gives the same points as the English version, in all the tests.
- The card from the deck: taking a card, the points, the invitations, and a failure of the AI.
- One real game by one player, in English, on 22 December 2026, on an earlier version. After it, the AI's judging was made stricter.

### Not tested yet

- The current English and Hebrew pages with the real AI.
- A game with a second real player.
- The stricter judging, "Say a little more", the rule about open questions and the card from the deck, with the real AI.
- Whether a similar game exists. A short web search did not find an identical game.

### Open decision

A wild card played below 10 points can take a player above 10, for example from 8 to 16. It needs to be decided whether this stays, or whether the wild card stops at 10.

### Proposals not yet approved

None of these is part of the game at present.

- Rounds with an ending: one question, a set time, a winner and a reset.
- Closing a loophole in invitations: a friend can fail on purpose, and the inviter gets a point every time.
- A public version that can be played without a Claude account.
