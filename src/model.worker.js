import { runModel } from "./engine.js";

let universe;
self.onmessage=({data:{D,extra,settings,version}})=>{
  if(D) universe=D;
  Object.assign(universe.cols,extra);
  const started=performance.now();
  const result=runModel(universe,settings);
  result.ms=performance.now()-started;
  self.postMessage({version,result});
};
