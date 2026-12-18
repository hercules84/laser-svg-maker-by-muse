// Runs the heavy tracing off the main thread.
import { build } from './core/pipeline.js';
import { finishProject } from './core/projects.js';
self.onmessage = (e) => {
  const { id, input, opts } = e.data;
  try {
    const res = input.kind === 'project' ? finishProject(input, opts) : build(input, opts);
    const transfer = res.photo ? [res.photo.pixels.buffer] : [];
    self.postMessage({ id, res }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};
