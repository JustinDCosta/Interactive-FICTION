// Story map (bonus): a read-only picture of the scene graph, generated from the data.
// Columns = how many choices it takes to reach a scene from the start (breadth-first
// search). Scenes that cannot be reached at all are drawn in a last column.

import { api } from '../api.js';
import { el, getIdFromUrl, showError, showLoading } from '../ui.js';

const container = document.querySelector('#story-map');
const storyId = getIdFromUrl('id');
const SVG_NS = 'http://www.w3.org/2000/svg';
const NODE_WIDTH = 170;
const NODE_HEIGHT = 44;
const GAP_X = 70;
const GAP_Y = 24;
const PADDING = 20;
const TOP = 60; // room above the first row for the arcs of backward choices

function svg(tag, attributes = {}, ...children) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    node.append(...children);
    return node;
}

async function load() {
    if (!container) return;
    // No story, no map: the story editor above already explains what is wrong.
    if (!storyId) {
        container.hidden = true;
        return;
    }
    showLoading(container, 'Drawing the story map…');
    try {
        render(await api.get(`/stories/${storyId}`));
        container.hidden = false;
    } catch (error) {
        if (error.status === 404) {
            container.hidden = true; // "story not found" is already shown once, above
            return;
        }
        showError(container, error, load);
    }
}

function layout(story) {
    const scenesById = new Map(story.scenes.map((scene) => [scene.id, scene]));
    const depth = new Map();
    if (scenesById.has(story.startSceneId)) {
        depth.set(story.startSceneId, 0);
        const queue = [story.startSceneId];
        for (let i = 0; i < queue.length; i++) {
            const scene = scenesById.get(queue[i]);
            for (const choice of scene.choices) {
                if (scenesById.has(choice.toSceneId) && !depth.has(choice.toSceneId)) {
                    depth.set(choice.toSceneId, depth.get(scene.id) + 1);
                    queue.push(choice.toSceneId);
                }
            }
        }
    }

    // Without a start scene nothing is "unreachable" yet (same rule as the publish check).
    const hasStart = depth.size > 0;
    const unreachableColumn = hasStart ? Math.max(...depth.values()) + 1 : 0;
    const columns = [];
    for (const scene of story.scenes) {
        const column = depth.has(scene.id) ? depth.get(scene.id) : unreachableColumn;
        (columns[column] ??= []).push(scene);
    }

    const positions = new Map();
    columns.forEach((scenes = [], column) => {
        scenes.forEach((scene, row) => {
            positions.set(scene.id, {
                x: PADDING + column * (NODE_WIDTH + GAP_X),
                y: TOP + row * (NODE_HEIGHT + GAP_Y),
                reachable: !hasStart || depth.has(scene.id),
            });
        });
    });
    const rows = Math.max(1, ...columns.map((scenes) => scenes?.length ?? 0));
    return {
        positions,
        width: PADDING * 2 + columns.length * NODE_WIDTH + Math.max(0, columns.length - 1) * GAP_X,
        height: TOP + PADDING + rows * NODE_HEIGHT + (rows - 1) * GAP_Y,
    };
}

function edgePath(from, to) {
    if (to.x > from.x) {
        // Forward: from the right side of one box to the left side of the next, as a curve.
        const startX = from.x + NODE_WIDTH;
        const startY = from.y + NODE_HEIGHT / 2;
        const endY = to.y + NODE_HEIGHT / 2;
        const middle = (startX + to.x) / 2;
        return `M${startX},${startY} C${middle},${startY} ${middle},${endY} ${to.x},${endY}`;
    }
    // Backward or a loop: an arc above the boxes, from the top of one to the top of the other.
    const startX = from.x + NODE_WIDTH / 2 - 14;
    const endX = to.x + NODE_WIDTH / 2 + 14;
    const top = Math.min(from.y, to.y) - 30 - Math.abs(from.x - to.x) * 0.1;
    return `M${startX},${from.y} C${startX},${top} ${endX},${top} ${endX},${to.y}`;
}

function shorten(text, max = 22) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function render(story) {
    const heading = el('h2', { id: 'story-map-heading' }, 'Story map');
    if (story.scenes.length === 0) {
        container.replaceChildren(heading, el('p', { class: 'state state-empty' }, 'Add scenes to see the map of your story.'));
        return;
    }

    const { positions, width, height } = layout(story);
    const drawing = svg('svg', { viewBox: `0 0 ${width} ${height}`, width, role: 'img', 'aria-labelledby': 'story-map-title' },
        svg('title', { id: 'story-map-title' }, `Map of “${story.title}”: ${story.scenes.length} scenes`),
        svg('defs', {},
            svg('marker', { id: 'map-arrow', viewBox: '0 0 10 10', refX: '10', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' },
                svg('path', { d: 'M0,0 L10,5 L0,10 z', class: 'map-arrow' }),
            ),
        ),
    );

    // Edges first, so the boxes are drawn on top of them.
    for (const scene of story.scenes) {
        for (const choice of scene.choices) {
            const from = positions.get(scene.id);
            const to = positions.get(choice.toSceneId);
            if (!from || !to) continue;
            drawing.append(svg('path', { d: edgePath(from, to), class: 'map-edge', 'marker-end': 'url(#map-arrow)' }, svg('title', {}, choice.label)));
        }
    }

    for (const scene of story.scenes) {
        const position = positions.get(scene.id);
        const classes = ['map-node'];
        if (scene.id === story.startSceneId) classes.push('is-start');
        if (scene.isEnding) classes.push('is-ending');
        if (!scene.isEnding && scene.choices.length === 0) classes.push('is-dead-end');
        if (!position.reachable) classes.push('is-unreachable');

        drawing.append(
            svg('a', { href: `/scene.html?id=${scene.id}` },
                svg('title', {}, scene.title),
                svg('rect', { x: position.x, y: position.y, width: NODE_WIDTH, height: NODE_HEIGHT, rx: 8, class: classes.join(' ') }),
                svg('text', { x: position.x + NODE_WIDTH / 2, y: position.y + NODE_HEIGHT / 2, class: 'map-label', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, shorten(scene.title)),
            ),
        );
    }

    const legendItem = (className, text) => el('li', {}, el('span', { class: className, 'aria-hidden': 'true' }), text);
    container.replaceChildren(
        heading,
        el('ul', { class: 'map-legend' },
            legendItem('is-start', 'start'),
            legendItem('is-ending', 'ending'),
            legendItem('is-dead-end', 'dead end'),
            legendItem('is-unreachable', 'unreachable'),
        ),
        el('div', { class: 'story-map-scroll' }, drawing),
        el('p', { class: 'hint' },
            story.startSceneId == null ? 'Choose a start scene to see which scenes can be reached. ' : '',
            'Read-only. Click a scene to edit it; hover an arrow to see its choice.'),
    );
}

// The story editor fires this after every successful change.
document.addEventListener('story:changed', load);
load();