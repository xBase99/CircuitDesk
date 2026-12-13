"use strict";
const BoardDiagrams = (() => {
  function validFrame(frame, validText) {
    return !!frame && [frame.X, frame.Y, frame.W, frame.H, frame.X + frame.W, frame.Y + frame.H]
      .every(n => Number.isInteger(n) && Math.abs(n) <= 20000) &&
      frame.W >= 4 && frame.H >= 4 && typeof frame.Grid === "boolean" &&
      validText(frame.Name, 60) && frame.Name.trim().length > 0;
  }

  function cable(project, first, second, circuit) {
    const {library, pinAt, check, equal, onWire, ends} = circuit;
    const a = library.get(first?.Kind), b = library.get(second?.Kind);
    if (!a?.connector || !b?.connector || first === second || a.pins.length !== b.pins.length)
      throw Error("cableSize");
    const pairs = a.pins.map(pin => [pinAt(first, pin), pinAt(second, b.pins.find(p => p[2] === pin[2]))]);
    pairs.sort((p, q) => p[0][1] - q[0][1]);
    const [left, right] = pairs[0];
    const direction = Math.sign(right[0] - left[0]);
    if (!direction || direction !== Math.sign(left[0] - first.X) || direction !== Math.sign(second.X - right[0]) ||
        pairs.some(([p, q], index) => p[0] !== left[0] || q[0] !== right[0] || q[1] - p[1] !== right[1] - left[1] ||
          (index > 0 && p[1] === pairs[index-1][0][1])))
      throw Error("cableFacing");

    const delta = right[1] - left[1], low = Math.min(left[0], right[0]), high = Math.max(left[0], right[0]);
    if (delta && high - low < pairs.length + 1) throw Error("cableSpace");
    const center = Math.floor((low + high - pairs.length + 1) / 2);
    const endpoints = project.Parts.flatMap(part => library.get(part.Kind).pins.map(pin => pinAt(part,pin)));
    endpoints.push(...project.Labels.map(circuit.origin), ...project.Junctions.map(circuit.origin));
    const result = [];
    for (const [index, [from, to]] of pairs.entries()) {
      const lane = center + (delta > 0 ? pairs.length - 1 - index : index);
      const bends = delta ? [from,[lane,from[1]],[lane,to[1]],to] : [from,to];
      const row = [];
      for (let i=1; i<bends.length; i++) {
        const [X1,Y1] = bends[i-1], [X2,Y2] = bends[i];
        const wire = {X1,Y1,X2,Y2};
        const allowed = point => equal(point,from) || equal(point,to);
        if (endpoints.some(p => !allowed(p) && onWire(p,wire)) ||
            project.Wires.concat(result).some(old => {
              const oldEnds = ends(old), newEnds = ends(wire);
              return oldEnds.some(p => !allowed(p) && onWire(p,wire)) ||
                newEnds.some(p => onWire(p,old) && (!allowed(p) || !oldEnds.some(q => equal(p,q)))) ||
                (oldEnds.every(p => allowed(p)) && oldEnds.every(p => onWire(p,wire)));
            })) throw Error("cableBlocked");
        row.push(wire);
      }
      result.push(...row);
    }
    if (project.Wires.length + result.length > 4000) throw Error("wiresLimit");
    const next = check({...project,Wires:project.Wires.concat(result)});
    if (next.nets.some(net => net.conflict &&
        net.terms.some(term => term.ref===first.Ref || term.ref===second.Ref))) throw Error("cableConflict");
    return result;
  }

  return {validFrame,cable};
})();
if (typeof module === "object") module.exports = BoardDiagrams;
