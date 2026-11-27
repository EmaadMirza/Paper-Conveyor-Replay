import { makeConveyor } from './conveyor.js';
const recorded = {"standard":[{"tier":1,"status":"running"},{"tier":1,"status":"succeeded"},{"tier":1,"status":"running"},{"tier":1,"status":"succeeded"},{"tier":1,"status":"running"},{"tier":1,"status":"succeeded"},{"tier":1,"status":"running"},{"tier":1,"status":"succeeded"}],"manual":[{"tier":1,"status":"running"},{"tier":1,"status":"succeeded"},{"tier":2,"status":"running"},{"tier":2,"status":"succeeded"},{"tier":3,"status":"running"},{"tier":3,"status":"succeeded"}]};
const $ = id => document.getElementById(id);
const motion = $('motion'), status = $('status');
const conveyor = makeConveyor($('scene'), motion);
const nodes = [1,2,3].map(tier => ({tier, online:1}));
let mode = 'standard', timer;
const complete = () => recorded[mode].filter(event => event.status === 'succeeded').length + ' jobs completed';
function select(next) {
  mode = next;
  clearTimeout(timer);
  conveyor.disconnect();
  conveyor.update(nodes, []);
  ['standard','manual'].forEach(key => $(key).setAttribute('aria-pressed', String(key === next)));
  $('mode-description').textContent = next === 'standard'
    ? 'Four ordinary requests arrived and the submitter’s online Owner worker completed them.'
    : 'The operator configured three jobs and selected eligible workers. The coordinator assigned one job to each pool.';
  status.textContent = complete();
}
$('standard').onclick = () => select('standard');
$('manual').onclick = () => select('manual');
$('replay').onclick = () => {
  if (motion.getAttribute('aria-pressed') === 'true') {
    status.textContent = 'Resume motion to replay assignments';
    return;
  }
  clearTimeout(timer);
  conveyor.disconnect();
  conveyor.update(nodes, recorded[mode]);
  status.textContent = 'Replaying recorded assignments';
  timer = setTimeout(() => { status.textContent = complete(); }, 2200);
};
select(mode);
