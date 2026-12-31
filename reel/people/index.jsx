// The people reels' compositions: `People`, one group's reel, and `PeoplePost`, one slide of
// the carousel. Decks come from tasks/fitness-year-people.mjs; the scenes from ./scenes.jsx.
import React from 'react';
import { AbsoluteFill, Composition, Sequence } from 'remotion';
import { BEAT, FPS, WIPE } from '../timeline.mjs';
import { INK } from '../motion.jsx';
import { PEOPLE_BEATS } from './layout.mjs';
import { PEOPLE_SCENES } from './scenes.jsx';
import { Cut } from './kit.jsx';
import { PeoplePost, POST } from './post.jsx';

const slotsOf = (deck) => {
  let from = 0;
  return (deck?.scenes || []).filter((s) => PEOPLE_SCENES[s.id]).map((s) => {
    const slot = { s, from, frames: PEOPLE_BEATS[s.id] * BEAT };
    from += slot.frames;
    return slot;
  });
};

const People = ({ deck }) => {
  const slots = slotsOf(deck);
  return (
    <AbsoluteFill style={{ background: INK }}>
      {slots.map(({ s, from, frames }, i) => {
        const Scene = PEOPLE_SCENES[s.id];
        return <Sequence key={i} from={from} durationInFrames={frames + (i < slots.length - 1 ? WIPE / 2 + 2 : 0)} name={s.id}><Scene d={deck} s={s} frames={frames} /></Sequence>;
      })}
      {slots.slice(1).map((x, i) => <Cut key={i} at={x.from} a={deck.a} b={deck.b} dir={i % 2 ? -1 : 1} />)}
    </AbsoluteFill>
  );
};

export const PeopleCompositions = () => (
  <>
    <Composition id="People" component={People} fps={FPS} width={1080} height={1920} durationInFrames={1} defaultProps={{ deck: null }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, slotsOf(props.deck).reduce((t, s) => t + s.frames, 0)) })} />
    <Composition id="PeoplePost" component={PeoplePost} fps={FPS} width={POST.width} height={POST.height} durationInFrames={1} defaultProps={{ slide: null }} />
  </>
);
