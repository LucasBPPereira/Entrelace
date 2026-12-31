export type Box = { left: number; top: number; right: number; bottom: number };
type Endpoint = { box: Box; y: number };
type Port = { x: number; y: number; exit: number };
type Visit = {
  col: number; row: number; axis: number; cost: number; score: number; key: number;
  previous: Visit | null; start: Port;
};

export function routeLink(boxes: Box[], from: Endpoint, to: Endpoint, gap = 9) {
  const ports = ({ box, y }: Endpoint) => [
    { x: box.left, y, exit: box.left - gap },
    { x: box.right, y, exit: box.right + gap }
  ];
  const obstacles = boxes.map(box => ({
    left: box.left - gap, right: box.right + gap,
    top: box.top - gap, bottom: box.bottom + gap
  }));
  const clear = (x1: number, y1: number, x2: number, y2: number, barriers: Box[]) => !barriers.some(box =>
    y1 === y2
      ? y1 > box.top && y1 < box.bottom && Math.min(x1, x2) < box.right && Math.max(x1, x2) > box.left
      : x1 > box.left && x1 < box.right && Math.min(y1, y2) < box.bottom && Math.max(y1, y2) > box.top
  );
  const exits = (endpoint: Endpoint) => ports(endpoint).filter(port => port.exit >= 0 &&
    clear(port.x, port.y, port.exit, port.y, obstacles.filter((_, index) => boxes[index] !== endpoint.box)));
  const starts = exits(from);
  const ends = exits(to);
  if (!starts.length || !ends.length) return null;

  // The expanded card edges form the corridors of the orthogonal routing grid.
  const xs = [...new Set(obstacles.flatMap(box => [box.left, box.right]).filter(x => x >= 0))].sort((a, b) => a - b);
  const ys = [...new Set([from.y, to.y, ...obstacles.flatMap(box => [box.top, box.bottom]).filter(y => y >= 0)])].sort((a, b) => a - b);
  const queue: Visit[] = [];
  const best = new Map<number, Visit>();
  const offer = (col: number, row: number, axis: number, cost: number, previous: Visit | null, start: Port) => {
    const key = (row * xs.length + col) * 2 + axis;
    if ((best.get(key)?.cost ?? Infinity) <= cost) return;
    const score = cost + Math.min(...ends.map(end => Math.abs(end.exit - xs[col]) + Math.abs(end.y - ys[row])));
    const item = { col, row, axis, cost, score, key, previous, start };
    best.set(key, item);
    queue.push(item);
  };
  for (const start of starts) offer(xs.indexOf(start.exit), ys.indexOf(start.y), 0, 0, null, start);

  let finish: {current: Visit; end: Port; cost: number} | undefined;
  while (queue.length) {
    let index = 0;
    for (let candidate = 1; candidate < queue.length; candidate++) {
      if (queue[candidate].score < queue[index].score) index = candidate;
    }
    const [current] = queue.splice(index, 1);
    if (finish && current.score >= finish.cost) break;
    if (best.get(current.key) !== current) continue;
    const {col, row, axis, cost, start} = current;
    const x = xs[col];
    const y = ys[row];
    const end = ends.find(port => port.exit === x && port.y === y);
    if (end && (!finish || cost + axis * 18 < finish.cost)) {
      finish = { current, end, cost: cost + axis * 18 };
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextX = xs[col + dx];
      const nextY = ys[row + dy];
      if (nextX === undefined || nextY === undefined || !clear(x, y, nextX, nextY, obstacles)) continue;
      const nextAxis = Number(dy !== 0);
      const distance = Math.abs(nextX - x) + Math.abs(nextY - y);
      offer(col + dx, row + dy, nextAxis, cost + distance + (axis === nextAxis ? 0 : 18), current, start);
    }
  }
  if (!finish) return null;
  const points = [[finish.end.x, finish.end.y]];
  for (let item: Visit | null = finish.current; item; item = item.previous) points.push([xs[item.col], ys[item.row]]);
  points.push([finish.current.start.x, finish.current.start.y]);
  return points.reverse();
}
