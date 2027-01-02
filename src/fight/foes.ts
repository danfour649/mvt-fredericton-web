/**
 * Who you can fight, and what each of them throws.
 *
 * Every blow is announced, and every blow has an answer: a swipe that gets
 * Rob clear of it. Miss him and the foe is left open for a moment, which is
 * when punches really count.
 */
export type Swipe = 'left' | 'right' | 'up' | 'down';

export interface Blow {
  id: string;
  /** Seconds from the first sign of it to the moment it lands. */
  tell: number;
  damage: number;
  /** Swipes that get clear of it. The first is the one the cue shows. */
  beats: Swipe[];
  /** Share of the damage that comes through a raised guard. */
  through: number;
  /** Seconds the foe is open after missing. */
  open: number;
  /** He steps out of arm's reach while winding up. */
  away?: boolean;
  /** How often it is picked, and the health share below which it appears. */
  often: number;
  below?: number;
  /** What to tell a first-timer. */
  tip: string;
}

export interface Foe {
  kind: 'moose' | 'bear' | 'person';
  name: string;
  tag: string;
  health: number;
  /** Seconds between attacks, longest to shortest. */
  rest: [number, number];
  blows: Blow[];
  /** Model of a person; the beasts share theirs with the street. */
  body?: string;
  /** How he leaves it. */
  beaten: string;
}

const LEFT = { beats: ['left', 'down'] as Swipe[], tip: 'It comes from the right. Swipe LEFT.' };
const RIGHT = { beats: ['right', 'down'] as Swipe[], tip: 'It comes from the left. Swipe RIGHT.' };

export const MOOSE: Foe = {
  kind: 'moose', name: 'THE MOOSE', tag: 'Downtown regular · 540 kg', health: 210, rest: [1.5, 0.7],
  beaten: 'THE MOOSE WALKS',
  blows: [
    { id: 'rake-right', tell: 1.05, damage: 16, ...LEFT, through: 0.3, open: 1.7, often: 3 },
    { id: 'rake-left', tell: 1.05, damage: 16, ...RIGHT, through: 0.3, open: 1.7, often: 3 },
    { id: 'butt', tell: 0.72, damage: 10, beats: ['down', 'left', 'right'], through: 0.1, open: 1.2, often: 2, below: 0.85, tip: 'Quick one. Swipe DOWN to hop back.' },
    { id: 'charge', tell: 1.5, damage: 26, beats: ['left', 'right'], through: 0.7, open: 2.6, away: true, often: 2, below: 0.8, tip: 'He is going to charge. Swipe LEFT or RIGHT.' },
    { id: 'stomp', tell: 1.35, damage: 24, beats: ['down'], through: 0.8, open: 2.1, away: true, often: 2, below: 0.6, tip: 'Hooves! Swipe DOWN to hop back.' },
  ],
};

export const BEAR: Foe = {
  kind: 'bear', name: 'THE BEAR', tag: 'Black bear · here for the bins', health: 170, rest: [1.3, 0.6],
  beaten: 'THE BEAR BACKS DOWN',
  blows: [
    { id: 'rake-right', tell: 0.9, damage: 14, ...LEFT, through: 0.3, open: 1.5, often: 3 },
    { id: 'rake-left', tell: 0.9, damage: 14, ...RIGHT, through: 0.3, open: 1.5, often: 3 },
    { id: 'butt', tell: 0.7, damage: 12, beats: ['down', 'left', 'right'], through: 0.1, open: 1.1, often: 2, below: 0.85, tip: 'Quick one. Swipe DOWN to hop back.' },
    { id: 'stomp', tell: 1.3, damage: 24, beats: ['down'], through: 0.8, open: 2, away: true, often: 2, below: 0.65, tip: 'Both paws! Swipe DOWN to hop back.' },
  ],
};

const LOCALS: { body: string; name: string; tag: string }[] = [
  { body: 'student', name: 'JORDAN', tag: 'Third year · owes you nothing' },
  { body: 'parka', name: 'BIG WAYNE', tag: 'Retired from the mill' },
  { body: 'coat', name: 'MEGHAN', tag: 'Late for a meeting' },
  { body: 'elder', name: 'DOT', tag: 'Curling champion, 1974' },
  { body: 'ruby', name: 'RUBY', tag: 'Just off shift' },
  { body: 'goth-man', name: 'RAVEN', tag: 'Plays bass' },
  { body: 'goth-woman', name: 'MORRIGAN', tag: 'Also plays bass' },
];

/** The fight against one of the people on the street. */
export function local(body: string): Foe {
  const who = LOCALS.find((l) => l.body === body) ?? LOCALS[0];
  return {
    kind: 'person', ...who, health: 115, rest: [1.2, 0.6],
    beaten: `${who.name} IS DONE`,
    blows: [
      { id: 'hook-right', tell: 0.95, damage: 11, ...LEFT, through: 0.25, open: 1.4, often: 3 },
      { id: 'hook-left', tell: 0.95, damage: 11, ...RIGHT, through: 0.25, open: 1.4, often: 3 },
      { id: 'jab', tell: 0.68, damage: 7, beats: ['down', 'left', 'right'], through: 0.1, open: 1, often: 2, tip: 'Quick one. Swipe DOWN to hop back.' },
      { id: 'kick', tell: 1.1, damage: 16, beats: ['down'], through: 0.6, open: 1.7, often: 2, below: 0.7, tip: 'A kick. Swipe DOWN to hop back.' },
    ],
  };
}
