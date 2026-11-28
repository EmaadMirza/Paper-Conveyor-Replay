import { makeConveyor } from './conveyor.js';

const $ = id => document.getElementById(id);
const pool = ['Owner', 'Shared', 'Fallback'];
const css = ['owner', 'shared', 'fallback'];
const motion = makeConveyor($('scene'), $('motion'));
let run;
let mode = 'standard';

function select(next) {
  if (run?.active) finish('Run stopped');
  mode = next;
  for (const name of ['standard','manual']) {
    $(name).setAttribute('aria-pressed', String(name === next));
    $(name + '-config').hidden = name !== next;
  }
  run = undefined;
  motion.disconnect();
  render('Ready');
}

function render(message, events) {
  const jobs = run?.jobs ?? [];
  for (const key of ['queued','running','completed','failed']) {
    $(key).textContent = String(jobs.filter(job => job.status === key).length);
  }
  $('arrived').textContent = String(jobs.length);
  if (message) $('status').textContent = message;
  if (run) {
    $('workers').replaceChildren(...run.workers.map(worker => {
      const node = document.createElement('div');
      const title = document.createElement('strong');
      const tag = document.createElement('span');
      const count = document.createElement('span');
      const meter = document.createElement('progress');
      tag.className = 'swatch ' + css[worker.tier - 1];
      title.append(tag, ' ' + worker.name);
      count.textContent = worker.completed + ' done · ' + worker.assigned + ' assigned';
      meter.max = Math.max(1, run.planned);
      meter.value = worker.completed;
      meter.setAttribute('aria-label', worker.name + ' completed requests');
      node.append(title, count, meter);
      return node;
    }));
    const trace = jobs.filter(job => job.worker).sort((a,b) => b.assignment - a.assignment).slice(0,10);
    if (trace.length) {
      $('trace').replaceChildren(...trace.map(job => {
        const row = document.createElement('tr');
        for (const text of ['Request ' + job.id, job.worker.name, job.status === 'completed' ? 'Completed' : job.status === 'running' ? 'Running' : job.status === 'cancelled' ? 'Cancelled' : 'Failed']) {
          row.insertCell().textContent = text;
        }
        if (job.digest) row.lastElementChild.title = 'SHA-256: ' + job.digest;
        return row;
      }));
    }
  } else {
    $('workers').innerHTML = '<p>Start a run to see worker totals.</p>';
    $('trace').innerHTML = '<tr><td colspan="3">Start a run to see assignments.</td></tr>';
  }
  if (events?.length) motion.update(pool.map((_,i) => ({
    tier:i+1, online:run.workers.filter(worker => worker.tier === i+1 && worker.online).length
  })), events);
}

function finish(message) {
  run.active = false;
  clearInterval(run.timer);
  if (message === 'Run stopped') {
    for (const job of run.jobs) if (job.status === 'queued' || job.status === 'running') job.status = 'cancelled';
  }
  for (const worker of run.workers) worker.thread.terminate();
  $('stop').disabled = true;
  $('start-standard').disabled = false;
  $('start-manual').disabled = false;
  render(message);
}

function canClaim(worker, job, elapsed) {
  if (worker.tier === 1) return job.owner;
  if (worker.tier === 2) return job.shared && elapsed >= 2000;
  return elapsed >= 5000;
}

function start(requests, rate, counts) {
  if (run?.active) return;
  const started = performance.now();
  const current = { active:true, jobs:[], workers:[], planned:requests.length, assignments:0 };
  run = current;
  $('trace').innerHTML = '<tr><td colspan="3">Waiting for the first assignment.</td></tr>';
  $('start-standard').disabled = true;
  $('start-manual').disabled = true;
  $('stop').disabled = false;
  for (const [i, count] of counts.entries()) {
    for (let n = 1; n <= count; n++) {
      const thread = new Worker(new URL('./hash-worker.js', import.meta.url));
      const worker = { thread, name:pool[i]+' '+n, tier:i+1, online:true, assigned:0, completed:0, job:null };
      current.workers.push(worker);
      thread.onmessage = ({ data }) => {
        if (!current.active || run !== current || worker.job?.id !== data.id) return;
        const job = worker.job;
        worker.job = null;
        if (data.error) job.status = 'failed';
        else { job.digest = data.digest; job.status = 'completed'; worker.completed++; }
        render();
      };
      thread.onerror = () => {
        worker.online = false;
        if (worker.job) worker.job.status = 'failed';
        worker.job = null;
        render('A browser worker stopped');
      };
    }
  }
  motion.disconnect();
  motion.update(counts.map((online,i) => ({ tier:i+1, online })),[]);
  render('Traffic running');
  current.timer = setInterval(() => {
    const now = performance.now();
    const arrivals = Math.min(requests.length, 1 + Math.floor((now-started)*rate/1000));
    let changed = false;
    while (current.jobs.length < arrivals) {
      const i = current.jobs.length;
      current.jobs.push({ ...requests[i], id:i+1, status:'queued', at:started+i*1000/rate });
      changed = true;
    }
    const assigned = [];
    const available = current.workers.filter(worker => worker.online && !worker.job)
      .sort((a,b) => a.tier - b.tier || a.assigned - b.assigned);
    for (const worker of available) {
      const job = current.jobs.find(job => job.status === 'queued' && canClaim(worker,job,now-job.at));
      if (!job) continue;
      job.status = 'running';
      job.worker = worker;
      job.assignment = ++current.assignments;
      worker.job = job;
      worker.assigned++;
      worker.thread.postMessage({ id:job.id, text:job.text });
      assigned.push({ tier:worker.tier, status:'running' });
    }
    const remaining = current.jobs.filter(job => job.status === 'queued' || job.status === 'running');
    if (arrivals === requests.length && !remaining.length) return finish('Run complete · ' + current.jobs.filter(job => job.status === 'completed').length + ' completed');
    if (arrivals === requests.length && remaining.every(job => job.status === 'queued' &&
        !current.workers.some(worker => worker.online && canClaim(worker,job,Infinity)))) {
      return finish(remaining.length + ' queued · no eligible workers');
    }
    if (changed || assigned.length) render('', assigned);
  },25);
}

function addGroup() {
  const list = $('groups');
  if (list.children.length >= 6) return;
  const row = $('request-group').content.firstElementChild.cloneNode(true);
  row.querySelector('.remove').onclick = () => { if (list.children.length > 1) row.remove(); };
  list.append(row);
}

$('standard').onclick = () => select('standard');
$('manual').onclick = () => select('manual');
$('stop').onclick = () => { if (run?.active) finish('Run stopped'); };
$('start-standard').onclick = () => start(Array.from({length:36},(_,i) => ({
  text:'Standard request '+(i+1), owner:i%3===0, shared:i%3===1
})), 8, [1,1,1]);
$('add-group').onclick = addGroup;
$('manual-form').onsubmit = event => {
  event.preventDefault();
  const counts = ['owner','shared','fallback'].map(name => Number($(name+'-count').value));
  const requests = [...$('groups').children].flatMap(row => Array.from(
    {length:Number(row.querySelector('.amount').value)}, () => ({
      text:row.querySelector('.payload').value,
      owner:row.querySelector('.owner').checked,
      shared:row.querySelector('.shared').checked
    })
  ));
  $('form-error').textContent = '';
  if (!counts.some(Boolean) || requests.length > 100) {
    $('form-error').textContent = 'Choose at least one worker and at most 100 total requests.';
    return;
  }
  start(requests, Number($('rate').value), counts);
};
addGroup();
select(mode);
