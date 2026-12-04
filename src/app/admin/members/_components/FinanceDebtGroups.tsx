"use client";

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { getClubFinance } from '@/lib/clubFinance';
import styles from './FinanceDashboard.module.css';

type Debt = Awaited<ReturnType<typeof getClubFinance>>['debts'][number];
export function groupFinanceDebts(debts: Debt[]) {
  const coaches = new Map<string, { id:string; name:string; debts:Debt[] }>();
  for (const debt of debts) {
    const memberships = debt.coaches?.length ? debt.coaches : [{id:'unassigned',name:'Без треньор'}];
    for (const coach of memberships) {
      const entry = coaches.get(coach.id) ?? {...coach,debts:[]};
      entry.debts.push(debt);
      coaches.set(coach.id,entry);
    }
  }
  return [...coaches.values()].sort((a,b) => a.name.localeCompare(b.name,'bg')).map(coach => {
    const groups = new Map<string, {id:string;name:string;debts:Debt[]}>();
    for (const debt of coach.debts) {
      const memberships = debt.groups?.filter(group => group.coachGroupId === coach.id) ?? [];
      for (const group of memberships.length ? memberships : [{id:'unassigned',name:'Без персонализирана група'}]) {
        const entry = groups.get(group.id) ?? {id:group.id,name:group.name,debts:[]};
        entry.debts.push(debt);
        groups.set(group.id,entry);
      }
    }
    return {...coach,groups:[...groups.values()].sort((a,b) => a.name.localeCompare(b.name,'bg'))};
  });
}

export default function FinanceDebtGroups({debts,renderDebt}:{debts:Debt[];renderDebt:(debt:Debt)=>ReactNode}) {
  const [openCoach,setOpenCoach] = useState<string | null>(null);
  const prefix = useId();
  return <div className={styles.debtCoachList}>{groupFinanceDebts(debts).map(coach => {
    const open = openCoach === coach.id;
    return <section className={styles.debtCoach} key={coach.id}>
      <h3><button type="button" aria-expanded={open} aria-controls={`${prefix}-${coach.id}`} onClick={() => setOpenCoach(open ? null : coach.id)}><span>{coach.name}<small>{coach.debts.length} състезатели</small></span><ChevronDown size={18} aria-hidden="true" style={{transform:open?'rotate(180deg)':undefined}} /></button></h3>
      <div id={`${prefix}-${coach.id}`} hidden={!open}>{coach.groups.map(group => <details className={styles.debtGroup} key={group.id}>
        <summary><span>{group.name}<small>{group.debts.length} състезатели</small></span><ChevronDown size={16} aria-hidden="true" /></summary>
        <ul className={styles.debtList}>{group.debts.map(renderDebt)}</ul>
      </details>)}</div>
    </section>;
  })}</div>;
}
