// Фоновый расчёт неба под новое положение солнца или луны
import { computeSky } from './sky.js?v=64290685';
onmessage = e => { const { dir, scale, id } = e.data, r = computeSky(dir[0], dir[1], dir[2], scale); postMessage({ ...r, id }, [r.data.buffer]); };
