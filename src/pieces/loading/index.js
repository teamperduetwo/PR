import { openTheatre } from '../cinematic/theatre.js';
import './loading.css';

const FILL_SECONDS = 5; // the lanterns light one by one even when everything is already loaded
const HOLD_SECONDS = 1.1;
const TIP_SECONDS = 6;

const TIPS = [
  ['Moving', 'Hold Shift to walk. Your dragon matches your pace.'],
  ['Dragons', 'A dragon follows only those it knows. Walk up to it and say hello.'],
  ['Looking around', 'Drag to turn the view. Scroll to step closer or further back.'],
];

/** The hall before sunrise: seven lanterns light as the village loads, then the doors open. */
export async function create(context) {
  const theatre = await openTheatre(context);
  const words = document.createElement('section');
  words.className = 'loading-words';
  words.innerHTML = `
    <div class="tip"><h2></h2><p></p></div>
    <div class="progress" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100"><strong></strong></div>`;
  const tip = words.querySelector('.tip');
  const progress = words.querySelector('.progress');
  let real = 0;
  let held = 0;
  let tipTime = 0;
  let tipIndex = 0;
  let arrived = null;

  const showTip = () => {
    const [heading, text] = TIPS[tipIndex % TIPS.length];
    tip.children[0].textContent = heading;
    tip.children[1].textContent = text;
    tip.getAnimations().forEach((animation) => animation.cancel());
    tip.animate([{ opacity: 0 }, { opacity: 1 }], 500);
    tipIndex += 1;
    tipTime = 0;
  };
  const showProgress = () => {
    const percent = Math.floor(theatre.progress * 100 + 0.001);
    if (progress.ariaValueNow === String(percent)) return;
    progress.ariaValueNow = String(percent);
    progress.firstElementChild.textContent = `${percent}%`;
  };

  return {
    render: (clear) => theatre.render(clear),
    resize: (...size) => theatre.resize(...size),
    get waiting() { return theatre.mode === 'wait'; },
    get arriving() { return theatre.mode === 'arrive'; },
    async show() {
      theatre.wait();
      showTip();
      showProgress();
      context.root.append(words);
      requestAnimationFrame(() => words.classList.add('on'));
    },
    setProgress(value) { real = value; },
    /** Resolves once the player has walked out of the hall. */
    hide() { return new Promise((resolve) => { arrived = resolve; }); },
    update(dt) {
      theatre.update(dt);
      if (theatre.mode === 'wait') {
        theatre.progress = Math.min(real, theatre.progress + dt / FILL_SECONDS);
        showProgress();
        tipTime += dt;
        if (tipTime > TIP_SECONDS) showTip();
        if (!arrived || theatre.progress < 1) return;
        held += dt;
        if (held > HOLD_SECONDS) {
          words.classList.remove('on');
          theatre.arrive();
        }
      } else if (theatre.arrived) {
        arrived?.();
        arrived = null;
      }
    },
    dispose() {
      words.remove();
      theatre.dispose();
    },
  };
}
