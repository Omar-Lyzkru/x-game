// What people say, in a bubble over their head. say() is the only way in, so a voice can later be hung on `heard`, which gets every line with a name that never changes.
import { V, cam, ray } from './world.js'; import { G } from './state.js'; import { floor, hypot, clamp, rnd, max } from './util.js';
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
  bank: ['Deposits only. Nobody makes withdrawals any more.', "Your money's safe here. That makes one of us.", 'Next.'], smokes: ["They'll kill you. That's nine dollars.", 'Same as yesterday?', "No matches. Company policy, since the fire."], threads: ['Black suits everybody, in the end.', 'The last owner only wore it once.', "Try it on. Mirror's broken."], arms: ["I don't ask. You don't tell.", 'All sales final. Very final.', "Everyone says it's for hunting."],
  robbed: ["Take it. It isn't mine.", 'Just take it and go!', "Please. I only work here."],
  cop: ['Stop there!', "Don't make this longer.", 'On the ground!', 'I have a shift to finish.', "You can't run out of this town."], caught: ['Got you.', "It's over.", 'Shh. Hold still.'], lost: ["Where'd they go?", 'Check the alley.', "They'll turn up. They always do."]
};
const last = {}, said = [], box = document.getElementById('talk'), p = V(), q = V(), d = V(); export const talk = { heard: null, lines: LINES };
/* o: a person. kind: which list. far: from how many metres it can be read */
export function say(o, kind, far = 12) {
  const L = LINES[kind]; if (!L || said.some(s => s.o === o && s.kind === kind)) return; hush(o); let i = floor(rnd(L.length)); if (i === last[kind]) i = (i + 1) % L.length; last[kind] = i; const el = document.createElement('div'); el.className = 'say'; el.append(document.createElement('span')); el.hidden = true; box.append(el);
  const s = { o, kind, text: L[i], el, t: 0, n: -1, far, life: 1.8 + L[i].length * .075, chk: 0, clear: true }; said.push(s); if (said.length > 4) drop(said[0]); talk.heard?.({ id: `${kind}.${i}`, text: s.text, who: o }); return s.text
}
const drop = s => { s.el.remove(); said.splice(said.indexOf(s), 1); s.o.talk = 0 };
export const hush = o => { for (const s of [...said]) if (!o || s.o === o) drop(s) }, saying = () => said;
export function updateTalk(dt) {
  for (const s of [...said]) {
    s.t += dt; const { o, el } = s; if (s.t > s.life || !o.g.parent) { drop(s); continue } const n = Math.min(s.text.length, floor(s.t * 34)); o.talk = n < s.text.length && s.text[n] !== ' ' ? 1 : 0; // letters come out one by one, and the mouth moves with them
    if (n !== s.n) { s.n = n; el.firstChild.textContent = s.text.slice(0, n); el.style.setProperty('--w', s.text.length) }
    o.b.head.getWorldPosition(p); p.y += .47; const r = p.distanceTo(cam.position); if ((s.chk -= dt) < 0) { s.chk = .15; d.copy(p).sub(cam.position).normalize(); const h = ray(cam.position, d, r); s.clear = !h || h.t > r - .5 }
    q.copy(p).project(cam); const show = q.z < 1 && r < s.far && s.clear && G.playing && !G.invOpen && Math.abs(q.x) < 1.05; el.hidden = !show; if (!show) continue; el.style.transform = `translate(-50%,-100%) translate(${((q.x * .5 + .5) * 100).toFixed(2)}vw,${(clamp(.5 - q.y * .5, .16, .9) * 100).toFixed(2)}vh) scale(${clamp(1.25 - r * .045, .6, 1.1).toFixed(3)})`; el.style.opacity = Math.min(1, (s.life - s.t) * 4)
  }
}
