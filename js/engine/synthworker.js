// Calcule les sons dans un fil séparé pour ne jamais ralentir l'affichage.
import { render, variants } from './synth.js';

onmessage = ({ data: { name, sr } }) => {
  const list = [];
  for (let v = 0; v < variants(name); v++) list.push(render(name, v, sr));
  postMessage({ name, sr, list }, list.map((d) => d.buffer));
};
