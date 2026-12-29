// What people say, in a bubble over their head. say() is the only way in, so a voice can later be hung on `heard`, which gets every line with a name that never changes.
import { V, cam, lens, ray } from './world.js'; import { G } from './state.js'; import { floor, abs, clamp, damp, rnd, max, min } from './util.js'; import { meet } from './viewmodel.js';
const LINES = {
  street: ['Keep walking.', 'What are you looking at?', 'It rained for nine days. Nobody noticed.', 'They shut the plant. Then the school. Then the lights.', 'I used to know everybody on this block.', "Don't sleep on the trains.", "You're not from here. Nobody is, any more.", 'My brother went into those woods. His coat came back.', 'Rent went up again. For what?', "You hear that hum at night? No? Give it time.", "Somebody's been knocking on my door. Three knocks. Never four.", 'I had a dog. Now I have a bowl.', 'The sun looks wrong lately.', "Everyone's leaving. Nobody arrives anywhere.", "If you find a way out, don't come back for me.", 'I count the windows with lights on. Six, last night.', 'Nothing good is open past dark.', "I'm fine. Everyone says they're fine.", 'I dreamt about this street. You were in it.', "They painted over the names. You can still read them when it's wet.", "Don't make friends here. It's a waste of a face.", 'You walk like somebody who owes money.'],
  night: ['You should be indoors.', 'Another one went missing. Page nine.', 'The dark is the quiet part. I like the quiet part.', "I can't sleep either.", 'Stay where the lamps are.'],
  smoke: ['Doctor gave me two years. That was four years ago.', 'I quit every morning.', "It's this or thinking.", 'Got a light? No. Of course not.', "Last pack. I always say that."],
  sit: ["This seat's taken. By nobody. Still taken.", "I'm waiting for a bus. There hasn't been a bus since spring.", "Sit if you like. Don't talk.", 'My feet gave out before I did.'],
  animal: ['People stare at the ears. Let them.', 'My mother filed hers down. For the job interview.', "I can hear your heart from here. Slow down."],
  human: ['Everyone round here has a tail and a story.', "No ears, no tail. Makes me the odd one, doesn't it."],
  woods: ['Turn around. The path does.', "You're the first face since Tuesday.", 'The trees are closer than yesterday.', "I'm not lost. I just stopped going back.", 'Something out here copies footsteps.'],
  wanted: ["I didn't see you. I didn't see anything.", "They're looking for you. They always find people.", 'Get away from me. I have a family. Had.'],
  gun: ['Put that away.', 'Do it, or put it down.', "You won't feel better after."],
  scared: ['No, no, no.', 'Not me. Please, not me.', 'Run!', 'Not again.', 'Leave me alone!'],
  hurt: ['...', 'Why?', "I can't get up."],
  bump: ['Watch it.', 'Move.', 'Hands off.'],
  bank: ['Deposits only. Nobody makes withdrawals any more.', "Your money's safe here. That makes one of us.", 'Next.'], smokes: ["They'll kill you. That's nine dollars.", 'Same as yesterday?', "No matches. Company policy, since the fire."], threads: ['Black suits everybody, in the end.', 'The last owner only wore it once.', "Try it on. Mirror's broken."], gas: ['Pump two. It is always pump two.', 'Tools are out back. Put them back.', 'Nobody drives through here by accident.', "Coffee's old. So am I."], thief: ['Open it. Slowly.', 'Everything in the bag.', 'You never saw us.', 'Hands where I can see them.'], thiefmad: ['Somebody is here!', 'Wrong night, hero.', 'Back off!'], saved: ['You... thank you.', 'First time anybody did that.', 'Take this. Please.'],
  arms: ["I don't ask. You don't tell.", 'All sales final. Very final.', "Everyone says it's for hunting."],
  cartel: ["This is private land.", 'You took a wrong turn.', "Turn round. I'll say it once.", 'Nothing grows here. Leave.', "Nobody knows you're out here. Think about that."], cartelmad: ['Wrong field, friend.', "Don't let them reach the trees!", 'Nobody walks off with it.'], own: ['Good soil. Quiet neighbours.', 'It pays better than the plant did.', "Boss. It's drying. Give it time.", 'Nobody asks about the last owners.'],
  clan: ["The mask stays on. It's the face that lies.", 'Sit. The fire knows you now.', 'They grow back overnight. We count them.', "Eat one, you'll hear them. Eat two, they'll hear you.", "We don't go near the metal door."], clanmad: ['The forest saw that.', 'Masks up!', 'Now you owe the ground.'],
  dealer: ["Not so loud.", 'Quality goes one way, money the other.', 'I was a teacher once.', 'You never saw me. I never saw you.'], tipfarm: ["There's a farm in the woods. The owners don't like visitors.", 'Follow the smell. Mind the fence.'], tipcamp: ['The mask people. They trade. Be polite.', 'Look for smoke over the trees. Bring weed.'],
  rumour: ["There's a door under the grass out there. Nobody opens it.", 'My uncle dug for the government. He pointed that way, once.', 'At night there is a light in the field. Low down. Blue.'], trip: ['Your eyes are enormous.', 'You keep looking behind me.', "Whatever it is you're seeing, it isn't there."],
  buyer: ['Back it up. Slower.', "That's a lot of green. I count fast.", 'Any trouble? Do not tell me.'],
  robbed: ["Take it. It isn't mine.", 'Just take it and go!', "Please. I only work here."],
  cop: ['Stop there!', "Don't make this longer.", 'On the ground!', 'I have a shift to finish.', "You can't run out of this town."], caught: ['Got you.', "It's over.", 'Shh. Hold still.'], lost: ["Where'd they go?", 'Check the alley.', "They'll turn up. They always do."]
};
const last = {}, said = [], box = document.getElementById('talk'), p = V(), q = V(), d = V(); export const talk = { heard: null, lines: LINES };
/* o: a person. kind: which list. far: from how many metres it can be read */
export function say(o, kind, far = 12) { // hidden places have their own lists, below
  const L = LINES[kind]; if (!L || said.some(s => s.o === o && s.kind === kind)) return; hush(o); let i = floor(rnd(L.length)); if (i === last[kind]) i = (i + 1) % L.length; last[kind] = i; const el = document.createElement('div'); el.className = 'say'; el.append(document.createElement('span')); el.hidden = true; box.append(el);
  const s = { o, kind, text: L[i], el, t: 0, n: -1, far, life: 1.8 + L[i].length * .075, chk: 0, clear: true, w: 0, h: 0, dx: 0, dy: 0, show: 1, set: false }; said.push(s); if (said.length > 4) drop(said[0]); talk.heard?.({ id: `${kind}.${i}`, text: s.text, who: o }); return s.text
}
const drop = s => { s.el.remove(); said.splice(said.indexOf(s), 1); s.o.talk = 0 };
export const hush = o => { for (const s of [...said]) if (!o || s.o === o) drop(s) }, saying = () => said;

/* ---------- where the bubbles go ---------- */
const EDGE = 10, GAP = 8, TAIL = 13, HUD = document.querySelectorAll('#wanted, #money, #grab, #prompt, #busted b, #busted span'); let taken = [], look = 0; // taken: the parts of the HUD no bubble may cover
/* the bubble with its tail tip at x,y. How far must it move so that it is on the screen and clear of everything in `full`? The least that will do: sideways while the tail still reaches the speaker, else up */
export function fit(x, y, w, h, full, W, H, was) {
  const x0 = x - w / 2, y0 = y - h, X = v => clamp(v, EDGE, max(EDGE, W - EDGE - w)), Y = v => clamp(v, EDGE, max(EDGE, H - EDGE - h)), xs = [X(x0)], ys = [Y(y0)], reach = max(0, w / 2 - 20); let best = null, bc = 1e9;
  if (was) { xs.push(X(x0 + was[0])); ys.push(Y(y0 + was[1])) } for (const r of full) { xs.push(X(r[0] - GAP - w), X(r[2] + GAP)); ys.push(Y(r[1] - GAP - h), Y(r[3] + GAP)) }
  for (const a of xs) for (const b of ys) { if (full.some(r => a < r[2] + GAP - .5 && a + w > r[0] - GAP + .5 && b < r[3] + GAP - .5 && b + h > r[1] - GAP + .5)) continue; const dx = a - x0, dy = b - y0, c = abs(dx) * .6 + max(0, abs(dx) - reach) * 3 + abs(dy) * (dy > 0 ? 2.5 : 1) + (was ? (abs(dx - was[0]) + abs(dy - was[1])) * .35 : 0); if (c < bc) { bc = c; best = [dx, dy] } } // it rather stays where it is than jumps to a spot that is hardly better
  return best }
function place(l, dt) {
  const W = innerWidth, H = innerHeight, full = []; if ((look -= dt) < 0) { look = .2; taken = [...HUD].filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => [r.left, r.top, r.right, r.bottom]) } full.push(...taken);
  for (const s of l) { // whoever spoke first keeps their place, the next one makes room
    const { el } = s; el.hidden = false; if (!s.w) { el.firstChild.textContent = s.text; s.w = el.offsetWidth + 1; s.h = el.offsetHeight; el.style.width = s.w + 'px'; el.style.height = s.h + 'px'; el.firstChild.textContent = s.text.slice(0, s.n) } const w = s.w * s.k, h = (s.h + TAIL) * s.k, f = fit(s.x, s.y, w, h, full, W, H, s.set ? s.to : null); if (!f) { el.hidden = true; s.set = false; continue }
    s.to = f; if (s.set) { const m = 1560 * dt; s.dx += clamp(damp(s.dx, f[0], 16, dt) - s.dx, -m, m); s.dy += clamp(damp(s.dy, f[1], 16, dt) - s.dy, -m, m) } else { s.dx = f[0]; s.dy = f[1]; s.show = 0; s.set = true } const c = fit(s.x + s.dx, s.y + s.dy, w, h, full, W, H); if (!c || abs(c[0]) + abs(c[1]) > 24) { s.dx = f[0]; s.dy = f[1]; s.show = 0 } else { s.dx += c[0]; s.dy += c[1] } s.show = min(1, s.show + dt * 7); const x = s.x + s.dx, y = s.y + s.dy, a = x - w / 2, b = y - h; /* it stays clear on the way there too. If something is in the way it does not fly past, it fades in on the other side */ full.push([a, b, a + w, b + h]);
    el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${(y - TAIL * s.k).toFixed(1)}px) scale(${s.k.toFixed(3)})`; el.style.setProperty('--tail', clamp((s.x - x) / s.k, 18 - s.w / 2, s.w / 2 - 18).toFixed(1) + 'px'); el.style.opacity = min(s.show, (s.life - s.t) * 4)
  }
}
export function updateTalk(dt) {
  const l = []; for (const s of [...said]) {
    s.t += dt; const { o, el } = s; if (s.t > s.life || !o.g.parent) { drop(s); continue } const n = min(s.text.length, floor(s.t * 34)); o.talk = n < s.text.length && s.text[n] !== ' ' ? 1 : 0; // letters come out one by one, and the mouth moves with them
    if (n !== s.n) { s.n = n; el.firstChild.textContent = s.text.slice(0, n) }
    o.b.head.getWorldPosition(p); if (s.kind !== 'cop' && s.kind !== 'lost') meet(p.x, p.z, 4.5); p.y += .34; const r = p.distanceTo(cam.position); if ((s.chk -= dt) < 0) { s.chk = .15; d.copy(p).sub(cam.position).normalize(); const h = ray(cam.position, d, r); s.clear = !h || h.t > r - .5 } // from your eyes, also in third person
    q.copy(p).project(lens.cam); if (q.z < 1 && r < s.far && s.clear && G.playing && !G.invOpen && abs(q.x) < 1.05) { s.x = (q.x * .5 + .5) * innerWidth; s.y = clamp(.5 - q.y * .5, 0, .9) * innerHeight + TAIL; s.k = clamp(1.25 - r * .045, .6, 1.1); l.push(s) } else { el.hidden = true; s.set = false }
  }
  if (l.length) place(l, dt)
}
