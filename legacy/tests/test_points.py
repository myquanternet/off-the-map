#!/usr/bin/env python3
"""Checks the rules of the game against the page itself, in English and in Hebrew.

    pip install playwright && playwright install chromium
    python3 tests/test_points.py

Each case writes a small game into the stand-in storage (dev/mock-claude.js), opens the page and reads the points
it shows. No AI is called: where a case plays a card, the AI's answer is given in advance.
"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
MOCK = (ROOT / 'dev' / 'mock-claude.js').read_text(encoding='utf-8')
SHOWN = ['Shown 1.', 'Shown 2.', 'Shown 3.', 'Shown 4.', 'Shown 5.']
HIDDEN = ['Hidden 1.', 'Hidden 2.', 'Hidden 3.', 'Hidden 4.', 'Hidden 5.']
NEXT = dict(question='What comes next?', taken=['n1', 'n2', 'n3', 'n4', 'n5'], hidden=['h1', 'h2', 'h3', 'h4', 'h5'])
NAMES = {'u1': 'Ada', 'u2': 'Ben', 'u3': 'Chen', 'u4': 'Dalia'}


def card(parent, by=None, at=1, **extra):
    """One card. parent '' makes an opening question."""
    d = dict(p=parent, step='an answer' if parent else '', q='A question?', taken=SHOWN, hidden=HIDDEN, at=at, **extra)
    if by:
        d['by'] = by
    return d


# Each case: a name, the stored game, and the points every player should have.
A = card('r', 'u1', 2)  # Ada surprised the AI on the opening question
CASES = [
    ('a first try that surprises the AI earns 1', dict(cards={'r': card(''), 'a': A}), {'Ada': 1}),
    ('a second card on the same question earns nothing more',
     dict(cards={'r': card(''), 'a': A, 'a2': card('r', 'u1', 3)}), {'Ada': 1}),
    ('after a rejected answer, a later card earns no point',
     dict(cards={'r': card(''), 'a': card('r', 'u1', 3)}, tries={'t': dict(src='r', by='u1', at=2, v='taken')}), {'Ada': 0}),
    ('"say a little more" does not count as a try',
     dict(cards={'r': card(''), 'a': card('r', 'u1', 3)}, tries={'t': dict(src='r', by='u1', at=2, v='thin')}), {'Ada': 1}),
    ('a card opened by disagreeing earns no point', dict(cards={'r': card(''), 'a': card('r', 'u1', 2, dis=1)}), {'Ada': 0}),
    ('continuing another player\'s card gives 2 to each',
     dict(cards={'r': card(''), 'a': A, 'b': card('a', 'u2', 3)}), {'Ada': 3, 'Ben': 3}),
    ('the same two players earn it only once on a card',
     dict(cards={'r': card(''), 'a': A, 'b': card('a', 'u2', 3), 'b2': card('a', 'u2', 4)}), {'Ada': 3, 'Ben': 3}),
    ('a third player on the same card earns it again',
     dict(cards={'r': card(''), 'a': A, 'b': card('a', 'u2', 3), 'c': card('a', 'u3', 4)}), {'Ada': 5, 'Ben': 3, 'Chen': 3}),
    ('an invited player who surprises the AI: 2 each, plus the guest\'s first-try point',
     dict(cards={'r': card(''), 'a': A, 'b': card('a', 'u2', 4)}, duels={'d': dict(card='a', by='u1', at=3)}),
     {'Ada': 3, 'Ben': 3}),
    ('an invited player who does not: 1 to the inviter',
     dict(cards={'r': card(''), 'a': A}, duels={'d': dict(card='a', by='u1', at=3, lost='u2', lostAt=4)}), {'Ada': 2}),
    ('a wild card doubles what the player holds at that moment',
     dict(cards={'r': card(''), 'a': A, 'b': card('a', 'u2', 3), 'c': card('b', 'u1', 4, wild=1)}), {'Ada': 9, 'Ben': 5}),
    ('a wild card that fails clears the player\'s points',
     dict(cards={'r': card(''), 'a': A}, busts={'x': dict(card='r', by='u1', at=3)}), {'Ada': 0}),
    ('from 10 points nothing more is added',
     dict(cards={'r': card(''), 'a': A, **{f'k{i}': card('a', f'u{i}', i + 1) for i in range(2, 8)}}),
     {'Ada': 11, 'Ben': 3, 'Chen': 3, 'Dalia': 3, 'u5': 3, 'u6': 3, 'u7': 3}),
    ('from 10 points an invited player who has played before adds nothing',
     dict(cards={'r': card(''), 'a': A, **{f'k{i}': card('a', f'u{i}', i + 1) for i in range(2, 7)}, 'w': card('a', 'u8', 10)},
          duels={'d': dict(card='a', by='u1', at=9)}),
     {'Ada': 11, 'Ben': 3, 'Chen': 3, 'Dalia': 3, 'u5': 3, 'u6': 3, 'u8': 3}),
    ('from 10 points an invited new player still adds 2',
     dict(cards={'r': card(''), 'a': A, **{f'k{i}': card('a', f'u{i}', i + 1) for i in range(2, 7)},
                 'w': card('a', 'u8', 10, nw=1)}, duels={'d': dict(card='a', by='u1', at=9)}),
     {'Ada': 13, 'Ben': 3, 'Chen': 3, 'Dalia': 3, 'u5': 3, 'u6': 3, 'u8': 3}),
    ('a card from the deck costs 1', dict(cards={'r': card(''), 'x': card('r', 'u1', 2, deck=1, src='r')}), {'Ada': -1}),
    ('a card from the deck on another player\'s question gives nobody the 2',
     dict(cards={'r': card(''), 'a': card('r', 'u2', 2), 'x': card('a', 'u1', 3, deck=1, src='a')}), {'Ada': -1, 'Ben': 1}),
    ('answering the question a deck card opened gives 2 to each',
     dict(cards={'r': card(''), 'x': card('r', 'u1', 2, deck=1, src='r'), 'y': card('x', 'u2', 3)}), {'Ada': 1, 'Ben': 3}),
    ('taking a card from the deck is not a try',
     dict(cards={'r': card(''), 'x': card('r', 'u1', 2, deck=1, src='r'), 'y': card('r', 'u1', 3)}), {'Ada': 0}),
    ('a card from the deck does not answer an invitation',
     dict(cards={'r': card(''), 'a': card('r', 'u2', 2), 'x': card('a', 'u1', 4, deck=1, src='a')},
          duels={'d': dict(card='a', by='u2', at=3)}), {'Ada': -1, 'Ben': 1}),
    ('an extra question drawn under the earlier rule still costs 1',
     dict(cards={'r': card(''), 'a': A}, hands={'h': dict(card='r', by='u1', at=3, q='Another?', taken=SHOWN, hidden=HIDDEN)}),
     {'Ada': 0}),
]

failed = 0


def check(name, got, want):
    global failed
    ok = got == want
    failed += not ok
    print(('  ok    ' if ok else '  FAIL  ') + name + ('' if ok else f'\n          got  {got}\n          want {want}'))


def open_page(browser, lang, db, replies=(), who='u9', at='#card-r'):
    page = browser.new_page(viewport={'width': 390, 'height': 900})
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.add_init_script(f'window.MOCK_DB={json.dumps(db)};window.MOCK_REPLIES={json.dumps(list(replies))};' + MOCK)
    page.goto((ROOT / lang / 'index.html').as_uri() + f'?as={who}{at}', wait_until='domcontentloaded')
    page.wait_for_timeout(350)
    return page


def points(page, me=None):
    """The points on the page, by player name. The page shows the viewer as "You", so `me` gives that row its name."""
    out = {}
    for li in page.query_selector_all('#score li'):
        name = li.query_selector('span:not(.bar10)').text_content()
        if 'me' in (li.get_attribute('class') or '') and me:
            name = NAMES[me]
        out[name] = int(li.query_selector('b').text_content().replace('−', '-'))
    return out


with sync_playwright() as p:
    browser = p.chromium.launch()
    for lang in ('en', 'he'):
        print(f'\n{lang}: points')
        for name, db, want in CASES:
            page = open_page(browser, lang, db)
            check(name, points(page), want)
            check(name + ' (no page errors)', page.errors, []) if page.errors else None
            page.close()

        print(f'{lang}: playing')
        base = dict(cards={'r': card(''), 'a': card('r', 'u2', 2)})

        page = open_page(browser, lang, json.loads(json.dumps(base)), [dict(verdict='off', match=None, why='New.', **NEXT)], who='u1')
        page.fill('#step', 'something new')
        page.click('#play')
        page.wait_for_timeout(300)
        state = page.evaluate('MOCK_STATE()')
        new = [c for c in state['cards'].values() if c.get('step') == 'something new']
        check('an accepted answer becomes a card and opens the next question',
              [len(new), new and new[0]['q'], page.text_content('#q')], [1, NEXT['question'], NEXT['question']])
        check('  and earns the first-try point', points(page, 'u1'), {'Ada': 1, 'Ben': 1})
        page.close()

        page = open_page(browser, lang, json.loads(json.dumps(base)), [dict(verdict='taken', match=6, why='Same idea.', **NEXT)], who='u1')
        page.fill('#step', 'hidden two')
        page.click('#play')
        page.wait_for_timeout(300)
        state = page.evaluate('MOCK_STATE()')
        check('an answer that matches a hidden prediction is not a card, and turns that prediction over',
              [len(state['cards']), [(r['src'], r['i']) for r in state.get('reveals', {}).values()],
               [t['v'] for t in state.get('tries', {}).values()]], [2, [('r', 1)], ['taken']])
        page.click('#still')
        page.wait_for_timeout(300)
        state = page.evaluate('MOCK_STATE()')
        check('  disagreeing opens the branch without a point',
              [len([c for c in state['cards'].values() if c.get('dis')]), points(page, 'u1')], [1, {'Ada': 0, 'Ben': 1}])
        page.close()

        page = open_page(browser, lang, json.loads(json.dumps(base)), [NEXT], who='u1')
        page.locator('#hand .t').first.click()
        page.click('#decky')
        page.wait_for_timeout(300)
        state = page.evaluate('MOCK_STATE()')
        taken = [c for c in state['cards'].values() if c.get('deck')]
        check('taking a shown card from the deck makes it the player\'s card with a new question',
              [len(taken), taken and taken[0]['step'], taken and taken[0]['by'], page.text_content('#q')],
              [1, SHOWN[0], 'u1', NEXT['question']])
        check('  and costs 1', points(page, 'u1'), {'Ada': -1, 'Ben': 1})
        check('  with no page errors', page.errors, [])
        page.close()

        # No answer given in advance: the stand-in AI in dev/mock-claude.js judges by exact words.
        page = open_page(browser, lang, json.loads(json.dumps(base)), who='u1')
        page.fill('#step', 'shown 2')
        page.click('#play')
        page.wait_for_timeout(300)
        page.fill('#step', 'a brand new idea')
        page.click('#play')
        page.wait_for_timeout(300)
        state = page.evaluate('MOCK_STATE()')
        check('the stand-in AI rejects a prediction word for word and accepts anything else',
              [[t['v'] for t in state.get('tries', {}).values()],
               len([c for c in state['cards'].values() if c.get('step') == 'a brand new idea']), page.errors],
              [['taken'], 1, []])
        page.close()
    browser.close()

print('\n' + ('ALL PASSED' if not failed else f'{failed} FAILED'))
sys.exit(1 if failed else 0)
