// What the first two levels say. The words and the rules are the product's, in
// internal/api/ui/teia-answer.js (tested by internal/api/teia-answer.test.mjs):
// this only gives them types, so the gallery cannot say something else.
import TeiaAnswer from 'teia-answer';
import type { TeiaChange, TeiaEdge, TeiaNode, TeiaReason, TeiaSnapshot } from '../../../plugins/grafana/src/teia/teia-ui';

type Scope = { roles: Map<string, 'member' | 'dependency'>; truncated?: boolean };
/** The parts of the component's own core that say which components a journey has and why it is red. */
export type Core = {
  journeyKeyOf(snapshot: TeiaSnapshot, preferred?: string): string;
  labelKeys(snapshot: TeiaSnapshot): string[];
  journeyNames(snapshot: TeiaSnapshot, key?: string): string[];
  journeyOf(snapshot: TeiaSnapshot, spec: string | { text: string; key?: string; value?: string; entry?: string }, options: { key: string }): Scope;
  scopeStats(snapshot: TeiaSnapshot, scope: Scope): { requestRate?: number; errorRate?: number; errorsUnknown?: boolean; errorCoverage?: number };
  journeyWhy(snapshot: TeiaSnapshot, scope: Scope): { subject: string; reason: TeiaReason | null };
};

/**
 * `working` needs every part seen first-hand. With a blind part it is `partly`,
 * and when teia cannot see how the journey is entered, it is `unknown`. The
 * map's own journey health does not make that difference.
 */
export type State = 'failing' | 'degraded' | 'unknown' | 'partly' | 'working';

export type Part = {
  id: string; kind: string; team?: string; depth: number;
  /** The journey starts here; `from` are its callers outside the journey. */
  start: boolean; from: string[];
  sight: 'seen' | 'blind' | 'declared' | 'outside'; health: TeiaNode['health']; reason?: TeiaReason;
};
export type Step = { from: string; to: string; purpose?: string; errorRate?: number; measured: number; silent: boolean; health: TeiaEdge['health'] };
export type Journey = {
  name: string; state: State; parts: Part[]; links: TeiaEdge[];
  /** Where the trail ends, in the component's own judgement. Not a proven root cause. */
  cause?: { part: string; id: string; reason: TeiaReason; team?: string; since?: string };
  trail: Step[]; purposes: Step[]; teams: string[]; blind: Part[]; inside: number;
  undeclared: TeiaEdge[]; silent: TeiaEdge[];
  /** Declared calls whose caller teia cannot see inside. */
  unchecked: number;
  /** Some call on the map is declared, so files and traffic can disagree. */
  compared: boolean;
  /** Share of the calls coming in that fail: what whoever uses the journey feels. Undefined when nobody measures it, 'some' when several ways in cannot be added up. */
  incoming?: number | 'some';
  /** Share of those calls whose outcome is measured. */
  measured: number;
  /** Seen first-hand, but teia cannot judge whether they work. */
  unmeasured: Part[];
  /** The journey goes on past the parts teia followed. */
  cut: boolean;
};
export type Ask = { kind: 'trouble' | 'sight' | 'source' | 'drift' | 'owner' | 'journeys'; who?: string; what: string; why: string };
export type Reading = {
  /** The label that names the journeys. */
  label: string;
  journeys: Journey[]; declared: boolean; parts: number; inside: number; blind: TeiaNode[]; noTeam: TeiaNode[];
  /** Without journeys: what each place where calls come in reaches. */
  ways: Journey[]; labels: string[];
  outside: number; undeclared: TeiaEdge[]; sourcesDown: string[]; sourcesPart: string[]; asks: Ask[]; since?: Difference; at: string;
};
export type Difference = { at: string; lines: string[] };

type Words = {
  read(core: Core, snapshot: TeiaSnapshot, options?: { changes?: TeiaChange[]; before?: TeiaSnapshot; label?: string }): Reading;
  /** The first line a person reads, and the one after it. */
  answer(reading: Reading): { first: string; rest: string };
  /** How far teia sees. It is said on every arrival, good news or bad. */
  sight(reading: Reading): string;
  sentence(journey: Journey): string;
  /** The first line about one journey, and the one after it. */
  verdict(journey: Journey): { first: string; rest: string };
  /** How far teia sees in one journey: numbers that add up to the parts drawn. */
  reach(journey: Journey, reading?: Reading): string;
  /** Who calls a part. A step says how far in it is, never by whom. */
  calledBy(journey: Journey, part: Part): string;
  /** What teia found along one call of the trail. */
  callSays(step: Step): string;
  /** What to say about trouble when no trail leads to one. */
  calm(journey: Journey): string;
  /** What whoever calls the journey feels; empty when there is nothing to say. */
  felt(journey: Journey): string | undefined;
  /** What the call in trouble is for, as a sentence; empty when no flows file says. */
  purpose(journey: Journey): string;
  plain(reason: TeiaReason): string;
  /** A team whose own parts are fine can still depend on trouble. */
  borrowed(journey: Journey): boolean;
  asText(reading: Reading, when: string): string;
  list(items: string[], most?: number): string;
  count(n: number, one: string, many?: string): string;
  capital(text: string): string;
  STATE_WORD: Record<State, string>;
};
export const { read, answer, sight, sentence, verdict, reach, calledBy, callSays, calm, felt, purpose, plain, borrowed, asText, list, count, capital, STATE_WORD } = TeiaAnswer as unknown as Words;
