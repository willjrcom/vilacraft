// Dirty navigation cells; changes outside the residence cost no grid work.
export function dirtyGridCells({x,z,step,cols,rows},bounds,padding=.55){
 const left=Math.max(0,Math.ceil((bounds.l-padding-x)/step)),right=Math.min(cols-1,Math.floor((bounds.r+padding-x)/step));
 const top=Math.max(0,Math.ceil((bounds.t-padding-z)/step)),bottom=Math.min(rows-1,Math.floor((bounds.b+padding-z)/step));
 const cells=[];
 for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++)cells.push(row*cols+col);
 return cells;
}
export function reconcileRecords(previous,next,key,equal){
 const old=new Map(previous.map(v=>[key(v),v])),add=[],remove=[];
 for(const value of next){const id=key(value),prior=old.get(id);if(prior&&equal(prior,value)){old.delete(id);continue}if(prior){remove.push(prior);old.delete(id)}add.push(value)}
 return {add,remove:[...remove,...old.values()]};
}
