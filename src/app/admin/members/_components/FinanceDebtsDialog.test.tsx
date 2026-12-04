import { beforeEach, expect, it, vi } from 'vitest';
import { isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const state=vi.hoisted(()=>({search:'',coach:'',group:'',index:0}));
vi.mock('react',async original=>({...await original<typeof import('react')>(),
  useEffect:()=>{},useRef:(current:unknown)=>({current}),useId:()=> 'debt-dialog-test',useState:()=>{const key=(['search','coach','group'] as const)[state.index++];return [state[key],(value:string)=>{state[key]=value;}];},
}));
import FinanceDebtsDialog from './FinanceDebtsDialog';
const debts=['Анна Петрова','Борис Иванов','Яна Георгиева'].map((name,index)=>({id:String(index),name,periods:['2026-10'],amount:'75.00',fee:'75.00',conflict:false,avatarUrl:null,coaches:[{id:index===2?'b':'a',name:index===2?'Втори треньор':'Първи треньор'}],groups:[{id:String(index),name:'Група '+index,coachGroupId:index===2?'b':'a'}]}));
type Node=ReactElement<Record<string,unknown>>;
function nodes(value:unknown):Node[]{
 if(Array.isArray(value))return value.flatMap(nodes);
 if(!isValidElement<Record<string,unknown>>(value))return [];
 return [value,...nodes(value.props.children)];
}
const draw=(onClose=vi.fn())=>{state.index=0;return FinanceDebtsDialog({debts,renderDebt:debt=><li key={debt.id}>{debt.name}</li>,onClose});};
beforeEach(()=>{state.search='';state.coach='';state.group='';});
it('shows every supplied player and an accessible search field',()=>{
 const html=renderToStaticMarkup(draw());
 expect(html).toContain('<dialog');expect(html).toContain('aria-labelledby=');
 expect(html).toContain('Търси състезател');expect(html).toContain('type="search"');
 expect(html).toContain('3 от 3 състезатели');
 for(const debt of debts)expect(html).toContain(debt.name);
});
it('filters Cyrillic names case-insensitively and restores all players when cleared',()=>{
 const change=(value:string)=>{const input=nodes(draw()).find(node=>node.type==='input')!;(input.props.onChange as (event:unknown)=>void)({target:{value}});};
 change('  ПЕТРОВА  ');
 let html=renderToStaticMarkup(draw());
 expect(html).toContain('Анна Петрова');expect(html).not.toContain('Борис Иванов');expect(html).toContain('1 от 3 състезатели');
 change('няма такъв');html=renderToStaticMarkup(draw());expect(html).toContain('Няма намерени състезатели.');
 change('');html=renderToStaticMarkup(draw());expect(html).toContain('3 от 3 състезатели');
});
it('closes through the close button and Escape',()=>{
 const close=vi.fn();const tree=draw(close);
 (nodes(tree).find(node=>node.type==='button')!.props.onClick as ()=>void)();
 expect(close).toHaveBeenCalledTimes(1);
 const preventDefault=vi.fn();(tree.props.onCancel as (event:unknown)=>void)({preventDefault});
 expect(preventDefault).toHaveBeenCalled();expect(close).toHaveBeenCalledTimes(2);
});

it('disables groups until a coach is selected and combines filters with search',()=>{
 let tree=draw();let selects=nodes(tree).filter(node=>node.type==='select');
 expect(selects[1].props.disabled).toBe(true);
 (selects[0].props.onChange as (event:unknown)=>void)({target:{value:'a'}});
 tree=draw();selects=nodes(tree).filter(node=>node.type==='select');
 expect(selects[1].props.disabled).toBe(false);
 expect(renderToStaticMarkup(tree)).toContain('2 от 3 състезатели');
 expect(renderToStaticMarkup(tree)).not.toContain('Група 2');
 (selects[1].props.onChange as (event:unknown)=>void)({target:{value:'0'}});
 expect(renderToStaticMarkup(draw())).toContain('1 от 3 състезатели');
 state.search='Борис';expect(renderToStaticMarkup(draw())).toContain('Няма намерени състезатели.');
 state.search='';
 (nodes(draw()).find(node=>node.type==='select')!.props.onChange as (event:unknown)=>void)({target:{value:'b'}});
 expect(state.group).toBe('');expect(renderToStaticMarkup(draw())).toContain('Яна Георгиева');
 (nodes(draw()).find(node=>node.type==='select')!.props.onChange as (event:unknown)=>void)({target:{value:''}});
 expect(renderToStaticMarkup(draw())).toContain('3 от 3 състезатели');
});
