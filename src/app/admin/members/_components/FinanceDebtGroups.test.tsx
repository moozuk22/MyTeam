import { expect, it } from 'vitest';
import { groupFinanceDebts } from './FinanceDebtGroups';
const debt = {id:'p',name:'Player',periods:['2026-10'],amount:'75',fee:'75',conflict:false,avatarUrl:null};
it('groups multi-coach and multi-group memberships without losing unassigned players',()=>{
 const result=groupFinanceDebts([
  {...debt,coaches:[{id:'a',name:'А'},{id:'b',name:'Б'}],groups:[{id:'g1',name:'Г1',coachGroupId:'a'},{id:'g2',name:'Г2',coachGroupId:'a'},{id:'g3',name:'Г3',coachGroupId:'b'}]},
  {...debt,id:'no-group',coaches:[{id:'a',name:'А'}]},
  {...debt,id:'no-coach'},
 ]);
 const a=result.find(c=>c.id==='a')!,b=result.find(c=>c.id==='b')!;
 expect(a.debts.map(p=>p.id)).toEqual(['p','no-group']);
 expect(a.groups.map(g=>g.id)).toEqual(['unassigned','g1','g2']);
 expect(b.groups.map(g=>g.id)).toEqual(['g3']);
 expect(result.find(c=>c.id==='unassigned')?.groups[0].debts[0].id).toBe('no-coach');
 expect(groupFinanceDebts([])).toEqual([]);
});
