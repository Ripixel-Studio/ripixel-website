// The year reel's Remotion root. One composition, `Reel`, renders the deck
// (tasks/fitness-year-share.mjs yearDeckModel) as back-to-back scenes in one of two cuts:
// 'reel' (Instagram Reels: no link band, Reel-safe margins) or 'story' (the link band).
// calculateMetadata works out the slots (reel/timeline.mjs) for the scenes that exist and
// hands them back as props, so the Node side (tasks/fitness-year-reel.mjs) reads the same
// timeline from selectComposition. `scenes` limits the deck to some ids (previews).
import React from 'react';
import { registerRoot, Composition, AbsoluteFill, Sequence, useCurrentFrame, interpolate } from 'remotion';
import { timeline, totalFrames, storyParts, WIPE, FPS } from './timeline.mjs';
import { SCENES } from './scenes/index.js';
import { PAPER, SafeProvider, Band, Wipe } from './motion.jsx';
import { PeopleCompositions } from './people/index.jsx';

/** A slow push-in across the whole scene, so a scene never sits dead still once its entrances land. */
const Push = ({ frames, children }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [0, frames], [1, 1.03], { extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: '50% 45%' }}>{children}</AbsoluteFill>;
};

const Reel = ({ deck, cut, slots = [] }) => {
  const byId = new Map((deck?.cards || []).map((c) => [c.id, c]));
  return (
    <SafeProvider cut={cut}>
      <AbsoluteFill style={{ background: PAPER }}>
        {slots.map((s, i) => {
          const Scene = SCENES[s.id];
          const tail = i < slots.length - 1 ? WIPE / 2 + 2 : 0; // runs under the wipe into the next
          return (
            <Sequence key={s.id} from={s.from} durationInFrames={s.frames + tail} name={s.id}>
              <Push frames={s.frames}><Scene card={byId.get(s.id)} deck={deck} frames={s.frames} /></Push>
            </Sequence>
          );
        })}
        {slots.slice(1).map((s, i) => <Wipe key={s.id} at={s.from} dir={i % 2 ? -1 : 1} />)}
        {cut === 'story' && <Band link={deck?.link || ''} pulseAt={slots.at(-1)?.id === 'next' ? slots.at(-1).from + 90 : -1} />}
      </AbsoluteFill>
    </SafeProvider>
  );
};

/** The deck's cards that have a scene (and are in `scenes`, when given), renumbered. */
function sceneCards(deck, scenes) {
  const keep = (deck?.cards || []).filter((c) => SCENES[c.id] && (!scenes?.length || scenes.includes(c.id)));
  return keep.map((c, i) => ({ ...c, n: i + 1, outOf: keep.length }));
}

const Root = () => (
  <Composition
    id="Reel"
    component={Reel}
    fps={FPS}
    width={1080}
    height={1920}
    durationInFrames={1}
    defaultProps={{ deck: { cards: [], link: '', year: 2026 }, cut: 'story' }}
    calculateMetadata={({ props }) => {
      const cards = sceneCards(props.deck, props.scenes);
      const deck = { ...props.deck, cards };
      const slots = timeline(deck);
      return { durationInFrames: Math.max(1, totalFrames(slots)), props: { ...props, deck, slots, parts: storyParts(slots) } };
    }}
  />
);

registerRoot(() => <><Root /><PeopleCompositions /></>);
