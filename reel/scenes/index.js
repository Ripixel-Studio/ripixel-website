// Every scene the reel can play, by deck card id (tasks/fitness-year-share.mjs). A card
// whose id is not here is left out of the reel.
import { Cover } from './cover.jsx';
import { Start } from './start.jsx';
import { Numbers } from './numbers.jsx';
import { Vs } from './vs.jsx';
import { Days } from './days.jsx';
import { Arc } from './arc.jsx';
import { Clock } from './clock.jsx';
import { Races } from './races.jsx';
import { Hyrox } from './hyrox.jsx';
import { Regulars } from './regulars.jsx';
import { Pbs } from './pbs.jsx';
import { Mix } from './mix.jsx';
import { Awards } from './awards.jsx';
import { Offclock } from './offclock.jsx';
import { Next } from './next.jsx';

export const SCENES = {
  cover: Cover,
  start: Start,
  numbers: Numbers,
  vs: Vs,
  days: Days,
  arc: Arc,
  clock: Clock,
  races: Races,
  hyrox: Hyrox,
  regulars: Regulars,
  pbs: Pbs,
  mix: Mix,
  awards: Awards,
  offclock: Offclock,
  next: Next,
};
