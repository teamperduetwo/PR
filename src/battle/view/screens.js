import './battle.css';
import { CARDS, cardById } from '../rules/cards.js';
import { DRAGONS, ORDERS, ROLES, TYPES, dragonById, teamBonuses } from '../rules/dragons.js';
import { RANKS, SEASON_WEEKS, rankOf } from '../rules/ladder.js';
import { CLAN_STYLE } from './style.js';

const mark = (clan) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="${CLAN_STYLE[clan].color}" d="${CLAN_STYLE[clan].mark}"/></svg>`;
const bar = (value, color = '') => `<div class="bar"><i style="--v:${Math.max(0, Math.min(100, value)).toFixed(1)}${color ? `;--c:${color}` : ''}"></i></div>`;
const signed = (value) => (Math.round(value) === 0 ? '0' : `<span class="${value >= 0 ? 'up' : 'downward'}">${value >= 0 ? '+' : '−'}${Math.abs(Math.round(value))}</span>`);
const PLACES = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];

/**
 * The battle's interface. Each screen is drawn from plain values, and every button names an action:
 * `on(action, id)` is called with it. The rules never see this file.
 */
export class Screens {
  constructor(root, { on }) {
    this.root = Object.assign(document.createElement('div'), { className: 'battle' });
    this.parts = {};
    for (const name of ['words', 'left', 'right', 'head', 'foot', 'centre', 'lesson']) {
      this.parts[name] = document.createElement('div');
      this.root.append(this.parts[name]);
    }
    this.shown = {};
    this.portraits = {};
    this.words = [];
    this.parts.lesson.setAttribute('role', 'status');
    this.root.addEventListener('click', (event) => {
      const button = event.target.closest('[data-do]');
      if (button && !button.disabled) on(button.dataset.do, button.dataset.id);
    });
    root.prepend(this.root); // under the pause menu
  }

  set visible(value) {
    this.root.hidden = !value;
  }

  /** Replaces a part only when its content changed, so that focus and hover survive. */
  #set(name, className, html) {
    if (this.shown[name] === className + html) return;
    const part = this.parts[name];
    const held = part.contains(document.activeElement) ? document.activeElement.dataset : null;
    this.shown[name] = className + html;
    part.className = className;
    part.innerHTML = html;
    part.hidden = !html;
    if (held?.do) part.querySelector(`[data-do="${held.do}"]${held.id ? `[data-id="${held.id}"]` : ''}`)?.focus();
  }

  clear(...names) {
    for (const name of names.length ? names : ['left', 'right', 'head', 'foot', 'centre', 'lesson']) this.#set(name, '', '');
  }

  #pic(id, action, className = '', note = '') {
    const { name } = dragonById[id];
    return `<button class="pic ${className}" data-do="${action}" data-id="${id}" aria-label="${name}" title="${name}"><img src="${this.portraits[id] ?? ''}" alt="">${note ? `<span class="mark">${note}</span>` : ''}</button>`;
  }

  #about(kind) {
    return `<h2>${kind.name}</h2><p class="quiet">${TYPES[kind.type].name} ${ROLES[kind.role].name.toLowerCase()}${kind.fly ? ', flies' : ''}. ${ROLES[kind.role].text}.</p>
      <p style="margin-top:.6em"><b>${kind.power.name}.</b> ${kind.power.text}</p>`;
  }

  // --- The hall: deck, ladder and a way into a match -----------------------------------------

  hall({ deck, hand, chosen, points, clans, lessonDone, problem }) {
    const { name, step, into, of, rank } = rankOf(points);
    this.#set('left', 'side left', `
      <h1>The Waking</h1><p style="margin-top:.5em">Clans meet in one small valley and fight for the ground beside a sleeping dragon. The last fire burning wins.</p>
      <div class="rule"></div>
      <div class="row apart"><h2>${name}${step ? ` ${step}` : ''}</h2><small>${of ? `${into} of ${of}` : `${points} points`}</small></div>
      <div style="margin:.5em 0">${bar(of ? (into / of) * 100 : 100)}</div>
      <small>${rank < RANKS.length - 1 ? `Next rank: ${RANKS[rank + 1]}. ` : ''}Seasons last ${SEASON_WEEKS} weeks. For now this ladder is practice, kept only in this browser.</small>
      <div style="display:grid;gap:.6em;margin-top:1.4em">
        ${lessonDone ? '' : '<button class="do main wide" data-do="lesson">Learn with four clans</button>'}
        <button class="do ${lessonDone ? 'main' : ''} wide" data-do="ranked" ${problem ? 'disabled' : ''}>Ranked match, six clans</button>
        <button class="do wide" data-do="practice" ${problem ? 'disabled' : ''}>Practice with ${{ 4: 'four', 6: 'six', 8: 'eight' }[clans]} clans</button>
        <div class="choice" aria-label="Clans in practice">${[4, 6, 8].map((n) => `<button data-do="clans" data-id="${n}" class="${n === clans ? 'on' : ''}">${n} clans</button>`).join('')}</div>
        ${lessonDone ? '<button class="do wide" data-do="lesson">Take the lesson again</button>' : ''}
        <button class="do wide" data-do="leave">Back to the village</button>
      </div>
      <p class="quiet" style="margin-top:1em">${problem ? `<b class="downward">${problem}</b>` : 'All other clans are computer-made for now.'}</p>`);

    const rows = Object.entries(TYPES).map(([type, { name: title }]) => `<div class="line"><span>${title}</span>${
      DRAGONS.filter((d) => d.type === type).map((d) => this.#pic(d.id, 'look', `${deck.includes(d.id) ? 'in' : ''} ${d.id === chosen ? 'on' : ''}`)).join('')}</div>`).join('');
    this.#set('right', 'side right', `<div class="row apart"><h3>Dragons</h3><small>${deck.length} of 8 in your deck</small></div>
      <div class="roster" style="margin:.6em 0 1em">${rows}</div>
      <div class="row apart"><h3>Valley cards</h3><small>${hand.length} of 4</small></div>
      <div class="cards" style="margin-top:.6em">${CARDS.map((c) => `<button class="card ${c.weather ? 'weather' : ''} ${hand.includes(c.id) ? 'on' : ''}" data-do="card" data-id="${c.id}" title="${c.text}"><b>${c.name}</b></button>`).join('')}</div>
      <p class="quiet" style="margin-top:.6em;min-height:2.7em" id="card-text"></p>`);
    this.parts.right.onpointerover = (event) => {
      const id = event.target.closest?.('.card')?.dataset.id;
      if (id) this.parts.right.querySelector('#card-text').textContent = cardById[id].text;
    };

    const kind = dragonById[chosen];
    const inDeck = deck.includes(chosen);
    this.#set('head', '', '');
    this.#set('foot', 'foot', `<div style="width:34em;text-align:center">${this.#about(kind)}
      <button class="do" style="margin-top:.8em" data-do="${inDeck ? 'drop' : 'add'}" data-id="${chosen}" ${!inDeck && deck.length >= 8 ? 'disabled' : ''}>${inDeck ? 'Take out of your deck' : deck.length >= 8 ? 'Your deck is full' : 'Add to your deck'}</button></div>`);
  }

  // --- Placing ------------------------------------------------------------------------------

  #clans({ match, you, holder }) {
    const top = Math.max(...match.standing.map((c) => c.fire));
    const leaders = match.standing.filter((c) => c.fire === top);
    return `<div class="clans">${[...match.clans].sort((a, b) => a.out - b.out || a.place - b.place || b.fire - a.fire || a.id - b.id).map((clan) => `
      <div class="clan ${clan.id === you ? 'you' : ''} ${clan.out ? 'out' : ''} ${leaders.length === 1 && leaders[0] === clan ? 'top' : ''}">${mark(clan.id)}<span>${clan.name}</span><em>${clan.out ? `${PLACES[clan.place].toLowerCase()}` : holder === clan.id ? 'holding' : Math.round(clan.fire)}</em>${bar(clan.out ? 0 : clan.fire, CLAN_STYLE[clan.id].color)}</div>`).join('')}</div>`;
  }

  #bonuses(ids) {
    const { types, active, fullWing } = teamBonuses(ids);
    const lines = active.map(({ type, level }) => `<p class="bonus"><b>${TYPES[type].name} ${level === 4 ? 'four' : 'two'}</b> ${TYPES[type].two}${level === 4 ? ` ${TYPES[type].four}` : ''}</p>`);
    if (fullWing) lines.push('<p class="bonus"><b>All three roles</b> 6% more health and damage.</p>');
    const near = Object.keys(types).filter((type) => types[type] === 1);
    if (!active.length && near.length) lines.push(`<p class="bonus off">A second ${TYPES[near[0]].name} dragon would wake its bonus.</p>`);
    return lines.join('') || '<p class="bonus off">Two dragons of one type share a bonus.</p>';
  }

  place({ match, you, plan, chosen, seconds, wind }) {
    const clan = match.clans[you];
    const full = plan.length >= match.teamSize;
    const left = match.teamSize - plan.length;
    const played = match.played.filter((p) => !p.kept);
    const weather = match.weather ? cardById[match.weather.id] : null;
    this.#set('left', 'side left card-size', `<h2>Camp fires</h2><small>All other clans are computer-made</small>${this.#clans({ match, you })}
      ${played.length ? `<div class="rule"></div>${played.map((p) => `<p class="row" style="margin-top:.35em"><b style="color:${CLAN_STYLE[p.clan].color}">${match.clans[p.clan].name}</b> played ${cardById[p.card].name}</p>`).join('')}` : ''}`);
    this.#set('head', 'head', `<h2>${match.final ? 'The final' : `Round ${match.round + 1} of ${match.rules.rounds}`}</h2>
      <p>${left ? `Place ${left === 1 ? 'one more dragon' : `${left} dragons`} by your camp` : 'Give each dragon an order, then press Ready'}</p>
      <div class="clock" data-clock ${seconds === null ? 'hidden' : ''}>${bar(100)}</div>`);
    const picked = plan.find((entry) => entry.id === chosen);
    this.#set('right', 'side right card-size', `
      <div class="wind"><svg viewBox="0 0 40 40" data-wind><circle cx="20" cy="20" r="18.5" fill="#0b0d0dcc" stroke="#d8b25c88"/><path d="M20 6l7 12h-4.500v15h-5V18H13z" fill="#ece5d3"/></svg><span>${wind}${weather ? `<br><span class="quiet">${weather.name}: ${weather.text}</span>` : ''}</span></div>
      <div class="rule"></div>
      ${chosen ? this.#about(dragonById[chosen]) : '<h2>Your team</h2>'}
      ${picked ? `<div class="orders">${Object.entries(ORDERS).map(([id, o], i) => `<button data-do="order" data-id="${id}" class="${picked.order === id ? 'on' : ''}"><kbd>${i + 1}</kbd><b>${o.name}</b><span>${o.text}</span></button>`).join('')}</div>` : ''}
      <div class="rule"></div>${this.#bonuses(plan.map((entry) => entry.id))}`);
    this.#set('foot', 'foot', `<div class="deck">${clan.deck.map((id) => {
      const placed = plan.find((entry) => entry.id === id);
      return `<div>${this.#pic(id, 'pick', `${placed ? 'used' : ''} ${id === chosen ? 'on' : ''}`, placed ? ORDERS[placed.order].name : '')}${dragonById[id].name}</div>`;
    }).join('')}</div>
      <div style="display:grid;gap:.5em"><button class="do" data-do="auto">Place for me</button><button class="do main" data-do="ready" ${full ? '' : 'disabled'}>Ready</button></div>`);
    this.#set('centre', '', '');
  }

  // --- Fighting -----------------------------------------------------------------------------

  fight({ match, you, holder, horn, watching }) {
    const { fight } = match;
    this.#set('left', 'side left card-size', `<h2>Camp fires</h2>${this.#clans({ match, you, holder })}`);
    this.#set('right', '', '');
    this.#set('head', 'head', `<h2>${fight.final ? 'The Sleeper is waking' : holder === you ? 'You hold the ground' : holder >= 0 ? `${match.clans[holder].name} holds the ground` : 'Nobody holds the ground'}</h2>
      <div class="clock" data-clock>${bar(100)}</div>`);
    const mine = fight.dragons.filter((d) => d.clan.id === you);
    this.#set('foot', 'foot', watching ? '<button class="do" data-do="leave-match">Leave the match</button>' : `<div class="team">${mine.map((d) => `<div class="mate" data-mate="${d.index}">${this.#pic(d.kind.id, 'none', '', ORDERS[d.order].name)}<b>${d.kind.name}</b>${bar(100)}${bar(0)}</div>`).join('')}</div>
      ${mine.every((d) => d.down) ? '<button class="do main" data-do="hurry">Skip to the end</button>' : fight.rules.horn ? `<button class="do ${horn === 'aim' ? 'main' : ''}" data-do="horn" ${horn === 'used' ? 'disabled' : ''}><kbd>F</kbd>${horn === 'aim' ? 'Click where to rally' : horn === 'used' ? 'Horn blown' : 'Blow the horn'}</button>` : ''}`);
    this.#set('centre', '', '');
  }

  /** The parts of a fight that move all the time. */
  tick({ clock, mates, windTurn }) {
    const line = this.parts.head.querySelector('[data-clock] i');
    line?.style.setProperty('--v', (clock * 100).toFixed(1));
    this.parts.right.querySelector('[data-wind] path')?.setAttribute('transform', `rotate(${windTurn.toFixed(1)} 20 20)`);
    for (const { index, health, power, down } of mates ?? []) {
      const mate = this.parts.foot.querySelector(`[data-mate="${index}"]`);
      if (!mate) continue;
      mate.classList.toggle('down', down);
      const [life, ready] = mate.querySelectorAll('i');
      life.style.setProperty('--v', (health * 100).toFixed(0));
      ready.style.setProperty('--v', (power * 100).toFixed(0));
    }
  }

  // --- After a fight ------------------------------------------------------------------------

  recap({ match, you, result, story, hand, card, cardsOpen, next }) {
    const clan = match.clans[you];
    const { parts } = result;
    this.#set('head', '', '');
    this.#set('right', '', '');
    this.#set('foot', '', '');
    this.#set('left', 'side left card-size', `<h2>Camp fires</h2>${this.#clans({ match, you })}`);
    this.#set('centre', 'panel', `<div style="width:39em">
      <h2>${story.headline}</h2>
      ${story.moment ? `<p style="margin-top:.6em">${story.moment.text}</p>` : ''}
      ${story.advice ? `<p style="margin-top:.4em;color:var(--gold-2)">${story.advice}</p>` : ''}
      <table style="margin-top:.9em">
        <tr><td>Beating ${result.beaten} ${result.beaten === 1 ? 'dragon' : 'dragons'}</td><td>${signed(parts.beaten)}</td></tr>
        <tr><td>Beside the Sleeper for ${Math.round(result.hold)} seconds</td><td>${signed(parts.hold)}</td></tr>
        <tr><td>${result.lost} of yours yielded</td><td>${signed(parts.yields)}</td></tr>
        <tr><td>The cold tonight</td><td>${signed(parts.cold)}</td></tr>
        <tr><td><b>Your camp fire</b></td><td>${Math.round(result.before)} to ${Math.round(result.after)}</td></tr>
      </table>
      ${clan.out ? '' : cardsOpen && hand.length ? `<div class="row apart" style="margin:1em 0 .5em"><h3>Play a valley card?</h3><small>The coldest fire chooses first</small></div>
      <div class="cards">${hand.map((id) => `<button class="card ${cardById[id].weather ? 'weather' : ''} ${id === card ? 'on' : ''}" data-do="play" data-id="${id}"><b>${cardById[id].name}</b><span>${cardById[id].text}</span></button>`).join('')}</div>` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:1.1em"><button class="do main" data-do="next">${next}</button></div></div>`);
    Object.assign(this.parts.centre.style, { left: '50%', top: '50%', translate: '-50% -50%' });
  }

  end({ match, you, place, story, ladder }) {
    this.#set('head', '', '');
    this.#set('right', '', '');
    this.#set('foot', '', '');
    this.#set('left', 'side left card-size', `<h2>Camp fires</h2>${this.#clans({ match, you })}`);
    const before = ladder && rankOf(ladder.before);
    const after = ladder && rankOf(ladder.after);
    this.#set('centre', 'panel', `<div style="width:30em;text-align:center">
      <h1>${PLACES[place]}</h1><p style="margin-top:.5em">${place === 1 ? 'Your fire was the last one burning.' : `Out of ${match.clans.length} clans.`} ${story?.headline ?? ''}</p>
      ${ladder ? `<div class="rule"></div><h2>${after.name}${after.step ? ` ${after.step}` : ''}</h2>
        <p style="margin:.4em 0">${ladder.change === 0 ? 'No points lost at this rank' : `${signed(ladder.change)} points`}${after.rank > before.rank ? `. You reached ${after.name}.` : ''}</p>
        ${bar(after.of ? (after.into / after.of) * 100 : 100)}` : ''}
      <div class="row" style="justify-content:center;margin-top:1.4em">
        ${match.phase === 'done' ? '' : '<button class="do" data-do="watch">Watch the rest</button>'}
        <button class="do" data-do="hall">Change your deck</button><button class="do main" data-do="again">Play again</button></div></div>`);
    Object.assign(this.parts.centre.style, { left: '50%', top: '50%', translate: '-50% -50%' });
  }

  lesson(text) {
    this.#set('lesson', 'lesson', text ?? '');
  }

  // --- Words on the field -------------------------------------------------------------------

  /** Shows a few words at a place in the world for a moment. */
  say(text, point) {
    if (this.words.length >= 3) return;
    const word = Object.assign(document.createElement('span'), { className: 'word', textContent: text });
    this.parts.words.append(word);
    const entry = { word, point };
    this.words.push(entry);
    setTimeout(() => {
      word.remove();
      this.words.splice(this.words.indexOf(entry), 1);
    }, 1500);
  }

  updateWords(toScreen) {
    for (const { word, point } of this.words) {
      const at = toScreen(point);
      word.style.transform = `translate(${at.x.toFixed(0)}px, ${at.y.toFixed(0)}px) translate(-50%, -100%)`;
    }
  }

  dispose() {
    this.root.remove();
  }
}
