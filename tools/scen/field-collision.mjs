import assert from 'node:assert/strict';
export const query = '?play=1&story=1&x4=1&quality=low';
export default async function({page,ev,shot}) {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.waitForFunction(()=>game.story&&game.mode==='play');
  const checks = await ev(async()=>{
    const p=game.props;
    const rails=p.rails.map(r=>{
      const x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2, k=Math.hypot(r.x1-r.x0,r.z1-r.z0);
      const a=(r.z1-r.z0)/k,b=(r.x0-r.x1)/k;
      const y=(r.y0+r.y1)/2+r.arch;
      return p.blocksRail({x:x+a,z:z+b,y:y-1},x-a,z-b,.35)&&!p.blocksRail({x:x+a,z:z+b,y:y+.1},x-a,z-b,.35);
    });
    const barrels=p.barrels.map(c=>{
      const v={x:c.x+.1,z:c.z,y:c.top-1};dbg.collide(v,.35);
      const w={x:c.x+.1,z:c.z,y:c.top+.1};dbg.collide(w,.35);
      return Math.abs(v.x-c.x)>.8&&Math.abs(w.x-c.x)<.2&&p.barrelFloor(w,0)===c.top;
    });
    return {rails,barrels};
  });
  assert(checks.rails.length>10 && checks.rails.every(Boolean));
  assert(checks.barrels.length>0 && checks.barrels.every(Boolean));
  assert.deepEqual(errors,[]);
  console.log('PASS rail and barrel height checks',checks.rails.length,checks.barrels.length);
}
