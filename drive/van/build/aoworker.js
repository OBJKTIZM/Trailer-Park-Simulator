import{runAO as a}from"./masks.js";self.onmessage=e=>{const s=a(e.data);self.postMessage(s,s.map(o=>o.buffer))};
