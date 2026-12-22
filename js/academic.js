import { director, clamp } from './motion.js?v=202612233';
import { range, ease } from './motion-config.js?v=202612233';

const relations = [
  ['frontend', 'backend', 'frontend-backend'],
  ['backend', 'data', 'backend-data'],
  ['backend', 'infra', 'backend-infra'],
  ['data', 'infra', 'data-infra'],
];

function scrollProgress(rect, height, amount = .72) {
  return clamp((height - rect.top) / (height * amount));
}

function mountTree() {
  const section = document.querySelector('[data-academic-tree]');
  if (!section) return;
  const svg = section.querySelector('.academic-tree-lines');
  const main = svg.querySelector('[data-draw="main"]');
  const branches = svg.querySelector('[data-branches]');
  const nodeLayer = svg.querySelector('[data-nodes]');
  const periods = [...section.querySelectorAll('[data-period]')];
  let paths = [main];
  let nodes = [];

  function layout() {
    const bounds = section.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    branches.replaceChildren(); nodeLayer.replaceChildren(); paths = [main]; nodes = [];
    const point = element => {
      const r = element.getBoundingClientRect();
      return { x: r.left - bounds.left + r.width / 2, y: r.top - bounds.top + r.height / 2 };
    };
    const addPath = (d, kind, periodIndex, itemIndex) => {
      const path = kind === 'main' ? main : document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', `tree-line ${kind === 'main' ? 'tree-main' : kind === 'subject' ? 'tree-branch' : 'tree-project-branch'}`);
      path.setAttribute('d', d); path.dataset.draw = kind; path.dataset.periodIndex = periodIndex;
      path.dataset.itemIndex = itemIndex; path.setAttribute('pathLength', '1'); path.style.strokeDasharray = '1';
      if (kind !== 'main') branches.append(path);
      if (kind !== 'main') paths.push(path); return path;
    };
    const addNode = (element, kind, periodIndex, itemIndex) => {
      const p = point(element), circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('class', `tree-node ${kind === 'period' ? 'tree-node-main' : 'tree-node-leaf'}`);
      circle.setAttribute('cx', p.x); circle.setAttribute('cy', p.y); circle.setAttribute('r', kind === 'period' ? '8' : '4.5');
      circle.dataset.periodIndex = periodIndex; circle.dataset.itemIndex = itemIndex;
      nodeLayer.append(circle); nodes.push(circle);
      return p;
    };
    const periodPoints = periods.map((period, index) => addNode(period.querySelector('.tree-period-node'), 'period', index, -1));
    if (periodPoints.length > 1) addPath(`M${periodPoints[0].x} ${periodPoints[0].y}H${periodPoints.at(-1).x}`, 'main', -1, -1);
    periods.forEach((period, periodIndex) => {
      const root = periodPoints[periodIndex], subjects = [...period.querySelectorAll('.tree-subject-branch')];
      subjects.forEach((subject, subjectIndex) => {
        const subjectPoint = addNode(subject.querySelector('.tree-subject-port'), 'subject', periodIndex, subjectIndex);
        const elbowY = Math.round((root.y + subjectPoint.y) / 2);
        addPath(`M${root.x} ${root.y}V${elbowY}H${subjectPoint.x}V${subjectPoint.y}`, 'subject', periodIndex, subjectIndex);
        [...subject.querySelectorAll('.tree-project-link')].forEach((link, projectIndex) => {
          const projectPoint = point(link);
          const endX = link.getBoundingClientRect().left - bounds.left + 3;
          const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          circle.setAttribute('class', 'tree-node tree-node-project'); circle.setAttribute('cx', endX); circle.setAttribute('cy', projectPoint.y); circle.setAttribute('r', '3.5');
          circle.dataset.periodIndex = periodIndex; circle.dataset.itemIndex = subjectIndex + projectIndex / 10; nodeLayer.append(circle); nodes.push(circle);
          addPath(`M${subjectPoint.x} ${subjectPoint.y}V${projectPoint.y}H${endX}`, 'project', periodIndex, subjectIndex + projectIndex / 10);
        });
      });
    });
    section.dataset.treeHeight = String(bounds.height);
  }
  layout();
  const resize = new ResizeObserver(layout); resize.observe(section);
  addEventListener('pagehide', () => resize.disconnect(), { once: true });

  director.add({ element: section, resize: layout, update({ rect, height, static: still }) {
    const p = still ? 1 : ease(scrollProgress(rect, height, .72));
    paths.forEach(path => {
      const periodIndex = Number(path.dataset.periodIndex), itemIndex = Number(path.dataset.itemIndex);
      const start = path.dataset.draw === 'main' ? .04 : path.dataset.draw === 'subject' ? .20 + periodIndex * .12 + itemIndex * .025 : .42 + periodIndex * .12 + (itemIndex % 1) * .025;
      const end = path.dataset.draw === 'main' ? .34 : path.dataset.draw === 'subject' ? .47 + periodIndex * .12 + itemIndex * .025 : .66 + periodIndex * .1 + (itemIndex % 1) * .025;
      path.style.strokeDashoffset = String(1 - range(p, start, end));
    });
    nodes.forEach(node => {
      const periodIndex = Number(node.dataset.periodIndex), itemIndex = Number(node.dataset.itemIndex);
      const reveal = still ? 1 : range(p, .20 + periodIndex * .12 + Math.max(0, itemIndex) * .025, .47 + periodIndex * .12 + Math.max(0, itemIndex) * .025);
      node.style.opacity = String(reveal);
      node.classList.toggle('is-lit', reveal > .8);
    });
    let active = -1, strongest = 0;
    periods.forEach((period, index) => {
      const local = still ? 1 : range(p, .20 + index * .18, .42 + index * .18);
      period.style.setProperty('--period-reveal', local);
      period.classList.toggle('is-current', local > strongest);
      if (local > strongest) { strongest = local; active = index; }
    });
    if (active >= 0 && active < periods.length && rect.top < height * .45 && rect.bottom > height * .3) {
      director.setLocation(`~/justin/${periods[active].dataset.period}/`);
    }
    return false;
  } });
}

function mountTechGraph() {
  const graph = document.querySelector('[data-tech-graph]');
  if (!graph) return;
  const section = graph.closest('#tecnologias');
  const svg = graph.querySelector('svg');
  const entities = new Map([...graph.querySelectorAll('[data-entity]')].map(node => [node.dataset.entity, node]));
  const lines = new Map(relations.map(([from, to, id]) => [id, svg.querySelector(`[data-relation="${id}"]`)]));
  const viewBox = svg.viewBox.baseVal;
  lines.forEach(path => { path?.setAttribute('pathLength', '1'); if (path) path.style.strokeDasharray = '1'; });

  function route(from, to, path) {
    const bounds = graph.getBoundingClientRect();
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const horizontal = Math.abs(b.left + b.width / 2 - (a.left + a.width / 2)) >= Math.abs(b.top + b.height / 2 - (a.top + a.height / 2));
    let sx, sy, ex, ey;
    if (horizontal) {
      const forward = b.left > a.left;
      sx = forward ? a.right : a.left; sy = a.top + a.height / 2;
      ex = forward ? b.left : b.right; ey = b.top + b.height / 2;
    } else {
      const forward = b.top > a.top;
      sx = a.left + a.width / 2; sy = forward ? a.bottom : a.top;
      ex = b.left + b.width / 2; ey = forward ? b.top : b.bottom;
    }
    const sxScale = viewBox.width / bounds.width, syScale = viewBox.height / bounds.height;
    const pointX = x => ((x - bounds.left) * sxScale).toFixed(1);
    const pointY = y => ((y - bounds.top) * syScale).toFixed(1);
    if (horizontal) {
      const middle = (sx + ex) / 2;
      path.setAttribute('d', `M${pointX(sx)} ${pointY(sy)}H${pointX(middle)}V${pointY(ey)}H${pointX(ex)}`);
    } else {
      const middle = (sy + ey) / 2;
      path.setAttribute('d', `M${pointX(sx)} ${pointY(sy)}V${pointY(middle)}H${pointX(ex)}V${pointY(ey)}`);
    }
  }

  function layout() {
    relations.forEach(([from, to, id]) => {
      const path = lines.get(id), a = entities.get(from), b = entities.get(to);
      if (path && a && b) route(a, b, path);
    });
  }

  function highlight(id) {
    const connected = new Set([id]);
    relations.forEach(([from, to]) => {
      if (from === id) connected.add(to);
      if (to === id) connected.add(from);
    });
    entities.forEach((entity, key) => {
      entity.classList.toggle('is-muted', !connected.has(key));
      entity.classList.toggle('is-highlighted', key === id);
    });
    relations.forEach(([from, to, key]) => lines.get(key)?.classList.toggle('is-active', from === id || to === id));
  }

  function clearHighlight() {
    entities.forEach(entity => entity.classList.remove('is-muted', 'is-highlighted'));
    lines.forEach(path => path.classList.remove('is-active'));
  }

  entities.forEach((entity, id) => {
    entity.querySelectorAll('.tech-node:not(a)').forEach(node => node.setAttribute('tabindex', '0'));
    entity.addEventListener('pointerenter', () => highlight(id));
    entity.addEventListener('pointerleave', clearHighlight);
    entity.addEventListener('focusin', () => highlight(id));
    entity.addEventListener('focusout', event => { if (!entity.contains(event.relatedTarget)) clearHighlight(); });
  });

  layout();
  const resize = new ResizeObserver(layout);
  resize.observe(graph);
  addEventListener('pagehide', () => resize.disconnect(), { once: true });

  director.add({ element: section, resize: layout, update({ rect, height, static: still }) {
    const p = still ? 1 : ease(scrollProgress(rect, height, .82));
    relations.forEach(([, , id], index) => {
      const line = lines.get(id);
      if (!line) return;
      const progress = still ? 1 : range(p, .08 + index * .11, .64 + index * .1);
      line.style.strokeDashoffset = String(1 - progress);
    });
    entities.forEach((entity, index) => {
      const progress = still ? 1 : range(p, .08 + index * .07, .34 + index * .08);
      entity.style.setProperty('--entity-reveal', progress);
    });
    return false;
  } });
}

export function mountAcademic() {
  mountTree();
  mountTechGraph();
}
