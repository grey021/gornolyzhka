// Фоновый расчёт неба под новое положение солнца или луны
import { computeSky } from './sky.js?v=621d3891';
onmessage = e => { const { dir, scale, id } = e.data, r = computeSky(dir[0], dir[1], dir[2], scale); postMessage({ ...r, id }, [r.data.buffer]); };
